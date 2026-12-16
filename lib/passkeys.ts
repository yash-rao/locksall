import { cookies } from "next/headers";
import { verifyAuthenticationResponse, type AuthenticationResponseJSON } from "@simplewebauthn/server";
import { prisma } from "./db";
import { createResetToken, hashResetToken } from "./tokens";
import { site } from "./security";

function cookieName() {
  return site().origin.startsWith("https:") ? "__Host-locksall-challenge" : "locksall-challenge";
}

export async function issue(challenge: string, sessionId: string | null) {
  const token = createResetToken();
  await prisma.webChallenge.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  await prisma.webChallenge.create({ data: {
    id: hashResetToken(token), challenge, sessionId, expiresAt: new Date(Date.now() + 180000),
  } });
  (await cookies()).set(cookieName(), token, {
    httpOnly: true, secure: site().origin.startsWith("https:"), sameSite: "strict", path: "/", maxAge: 180,
  });
}

export async function consume(sessionId: string | null) {
  const token = (await cookies()).get(cookieName())?.value;
  if (!token) throw new Error("Missing challenge");
  const row = await prisma.webChallenge.delete({ where: {
    id: hashResetToken(token), sessionId, expiresAt: { gt: new Date() },
  } });
  return row.challenge;
}

export async function verifyPasskey(raw: string) {
  const { origin, rpID } = site();
  const response: AuthenticationResponseJSON = JSON.parse(raw);
  const expectedChallenge = await consume(null);
  if (typeof response.id !== "string") return null;
  const key = await prisma.passkey.findUnique({ where: { id: response.id, rpId: rpID } });
  if (!key || response.response.userHandle !== Buffer.from(key.userId).toString("base64url")) return null;
  const result = await verifyAuthenticationResponse({
    response, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
    credential: { id: key.id, publicKey: new Uint8Array(Buffer.from(key.publicKey, "base64url")), counter: Number(key.counter) },
  });
  if (!result.verified) return null;
  return { key, counter: result.authenticationInfo.newCounter };
}
