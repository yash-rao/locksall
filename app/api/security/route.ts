import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { Secret } from "otpauth";
import { randomBytes } from "node:crypto";
import { generateAuthenticationOptions, generateRegistrationOptions, verifyRegistrationResponse } from "@simplewebauthn/server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { issue, consume } from "@/lib/passkeys";
import { checkFactor, lockAccount, seal, securityReady, site, validatedStep } from "@/lib/security";
import { hashResetToken } from "@/lib/tokens";

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}
const denied = () => reply({ message: "Sign in again to manage security." }, 401);
const invalid = () => reply({ message: "Check your password and use a fresh code if two-step sign-in is on." }, 400);

// Read-only capability check. No account, credential or configuration data is returned.
export async function HEAD(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const ready = new URL(site().origin).host === request.headers.get("host") && await securityReady();
    return new Response(null, { status: ready ? 204 : 503, headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user.id) return denied();
  if (!session.sid) return reply({ available: false });
  const userId = session.user.id;
  const [keys, factor, sessions] = await Promise.all([
    prisma.passkey.findMany({ where: { userId }, select: { id: true, createdAt: true, rpId: true } }),
    prisma.authenticator.findUnique({ where: { userId }, select: { recovery: true } }),
    prisma.loginSession.findMany({
      where: { userId, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" },
      select: { id: true, device: true, createdAt: true, method: true },
    }),
  ]);
  return reply({ available: true, keys, sessions, current: session.sid, remaining: factor?.recovery.length ?? null });
}

export async function POST(request: Request) {
  try {
    const { origin, rpID } = site();
    if (request.headers.get("origin") !== origin ||
        request.headers.get("content-type")?.split(";")[0] !== "application/json") {
      return reply({ message: "Use the configured LocksAll site to continue." }, 403);
    }
    const { action, password, code, credential, id } = await request.json();
    if (action === "signin") {
      if (!await securityReady()) return reply({ message: "Passkeys are not available yet." }, 503);
      const options = await generateAuthenticationOptions({ rpID, userVerification: "required" });
      await issue(options.challenge, null);
      return reply({ options });
    }
    const session = await getServerSession(authOptions);
    const sid = session?.sid;
    if (!session || !sid) return denied();
    const userId = session.user.id;
    const welcome = action === "welcome" || action === "welcome-save";
    const binding = welcome ? "welcome:" + sid : sid;
    if (action === "register" || action === "welcome") {
      // Verify the password before the device creates a new credential.
      const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      // A second tab may have replaced the signed-in account during signup.
      if (welcome && (id !== userId || Date.now() - user.createdAt.getTime() > 180000)) {
        return reply({ available: false });
      }
      if (typeof password !== "string" || !verifyPassword(password, user.passwordHash)) return invalid();
      const keys = await prisma.passkey.findMany({ where: { userId, rpId: rpID } });
      if (welcome && (keys.length || await prisma.authenticator.findUnique({ where: { userId } }))) {
        return reply({ available: false });
      }
      const options = await generateRegistrationOptions({
        rpName: "LocksAll", rpID, userName: session.user.email!, userID: new TextEncoder().encode(userId),
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
        excludeCredentials: keys.map(key => ({ id: key.id })),
      });
      await issue(options.challenge, binding);
      return reply({ options });
    }

    const registration = action === "save" || action === "welcome-save" ? await verifyRegistrationResponse({
      response: credential, expectedChallenge: await consume(binding), expectedOrigin: origin,
      expectedRPID: rpID, requireUserVerification: true,
    }) : null;

    return await prisma.$transaction(async tx => {
      await lockAccount(tx, userId);
      const current = await tx.loginSession.findUnique({ where: { id: sid, userId, expiresAt: { gt: new Date() } } });
      if (!current) return denied();
      if (action === "revoke" && typeof id === "string" && id !== sid) {
        await tx.loginSession.deleteMany({ where: { id, userId } });
        return reply({ message: "Session ended." });
      }
      if (welcome) {
        // This single-use, password-authorized challenge can only add the first key.
        if (!registration?.verified || await tx.passkey.findFirst({ where: { userId } }) ||
            await tx.authenticator.findUnique({ where: { userId } })) return invalid();
      } else {
        const account = await tx.user.findUniqueOrThrow({ where: { id: userId } });
        if (typeof password !== "string" || !verifyPassword(password, account.passwordHash)) return invalid();
      }
      if (action === "enable") {
        if (!current.pending || !current.pendingAt || Date.now() - current.pendingAt.getTime() > 600000) {
          return reply({ message: "Setup expired. Start again." }, 400);
        }
        const step = validatedStep(current.pending, userId, String(code));
        if (step === null) return reply({ message: "Enter the current six-digit code." }, 400);
        const codes = Array.from({ length: 8 }, () => randomBytes(10).toString("hex"));
        await tx.authenticator.create({ data: {
          userId, secret: current.pending, lastStep: step, recovery: codes.map(hashResetToken),
        } });
        await tx.loginSession.update({ where: { id: sid }, data: { pending: null, pendingAt: null } });
        await tx.loginSession.deleteMany({ where: { userId, id: { not: sid } } });
        return reply({ message: "Two-step sign-in is on. Other sessions ended.", codes });
      }
      if (action === "setup") {
        if (await tx.authenticator.findUnique({ where: { userId } })) return invalid();
        const secret = new Secret({ size: 20 }).base32;
        await tx.loginSession.update({ where: { id: sid }, data: { pending: seal(secret, userId), pendingAt: new Date() } });
        return reply({ secret });
      }
      if (!await checkFactor(tx, userId, String(code || ""))) return invalid();
      if (action === "disable") {
        await tx.authenticator.delete({ where: { userId } });
        return reply({ message: "Two-step sign-in is off." });
      }
      if (action === "remove" && typeof id === "string") {
        await tx.passkey.delete({ where: { id, userId } });
        await tx.loginSession.deleteMany({ where: { userId, method: "Passkey", id: { not: sid } } });
        return reply({ message: "Passkey removed. Other passkey sessions ended." });
      }
      if (registration?.verified) {
        const key = registration.registrationInfo.credential;
        await tx.passkey.create({ data: {
          id: key.id, userId, rpId: rpID, publicKey: Buffer.from(key.publicKey).toString("base64url"), counter: key.counter,
        } });
        return reply({ message: "Passkey added. You can use it at sign-in." });
      }
      return invalid();
    });
  } catch {
    return reply({ message: "Could not verify this request. Refresh and try again." }, 400);
  }
}
