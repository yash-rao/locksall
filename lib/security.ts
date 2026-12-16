import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { TOTP } from "otpauth";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { hashResetToken } from "./tokens";

// Existing installations keep password access until the additive migration runs.
// A partial migration or query error must never bypass an enrolled factor.
export async function securityReady() {
  const [row] = await prisma.$queryRaw<{ present: number }[]>`
    SELECT count(*)::int AS present FROM information_schema.tables
    WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'
    AND table_name IN ('LoginSession','Authenticator','Passkey','WebChallenge')`;
  if (row.present === 4) return true;
  if (row.present || process.env.VERCEL_ENV === "production") throw new Error("Incomplete security schema");
  return false;
}

export function site() {
  const url = new URL(process.env.NEXTAUTH_URL || "http://localhost:3000");
  if (url.protocol !== "https:" && url.hostname !== "localhost") throw new Error("HTTPS required");
  return { origin: url.origin, rpID: url.hostname };
}

export async function lockAccount(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${id} FOR UPDATE`;
}

function encryptionKey() {
  const key = process.env.AUTHENTICATOR_KEY || process.env.NEXTAUTH_SECRET;
  if (!key) throw new Error("Missing encryption key");
  return createHash("sha256").update("locksall/totp/v1/" + key).digest();
}

export function seal(secret: string, userId: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from(userId));
  const body = Buffer.concat([cipher.update(secret), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

export function validatedStep(value: string, userId: string, code: string) {
  if (!/^\d{6}$/.test(code)) return null;
  const data = Buffer.from(value, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), data.subarray(0, 12));
  decipher.setAAD(Buffer.from(userId));
  decipher.setAuthTag(data.subarray(12, 28));
  const secret = Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString();
  const timestamp = Date.now();
  const delta = new TOTP({ secret }).validate({ token: code, timestamp, window: 1 });
  return delta === null ? null : BigInt(Math.floor(timestamp / 30000) + delta);
}

// Called with the account row locked so simultaneous requests cannot reuse codes.
export async function checkFactor(tx: Prisma.TransactionClient, userId: string, input: string) {
  const where = { userId };
  const factor = await tx.authenticator.findUnique({ where });
  if (!factor) return true;
  if (factor.retryAt && factor.retryAt > new Date()) return false;
  const code = input.trim().toLowerCase();
  const digest = hashResetToken(code);
  const recovery = factor.recovery.filter(hash => hash !== digest);
  const step = validatedStep(factor.secret, userId, code);
  if (recovery.length < factor.recovery.length || (step !== null && step > factor.lastStep)) {
    await tx.authenticator.update({ where, data: {
      recovery, lastStep: step ?? factor.lastStep, failures: 0, retryAt: null,
    } });
    return true;
  }
  const failures = factor.failures + 1;
  await tx.authenticator.update({ where, data: failures >= 5
    ? { failures: 0, retryAt: new Date(Date.now() + 300000) } : { failures } });
  return false;
}
