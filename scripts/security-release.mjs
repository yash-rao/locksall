// Run only after a successful build of the LocksAll production branch.
import { readFile } from "node:fs/promises";
import { Prisma, PrismaClient } from "@prisma/client";

const tables = ["LoginSession", "Passkey", "Authenticator", "WebChallenge"];
const base = ["User", "Card", "AuditEvent", "EarlyAccessLead", "PasswordResetToken"];

export function production(env) {
  return env.VERCEL === "1" && env.VERCEL_ENV === "production";
}

export function checkDeployment(env) {
  if (env.VERCEL_GIT_REPO_OWNER !== "yash-rao" || env.VERCEL_GIT_REPO_SLUG !== "locksall" ||
      env.VERCEL_GIT_COMMIT_REF !== "main") throw new Error("Unexpected production source");
  if (!env.DATABASE_URL || !env.NEXTAUTH_SECRET?.trim()) throw new Error("Database or authentication secret missing");
  if (env.AUTHENTICATOR_KEY && Buffer.byteLength(env.AUTHENTICATOR_KEY) < 32) {
    throw new Error("Authenticator key must be at least 32 bytes");
  }
}

async function verify(tx) {
  // Check every column against the generated Prisma client without returning user data.
  for (const name of tables) {
    const model = Prisma.dmmf.datamodel.models.find(model => model.name === name);
    const fields = model.fields.filter(field => field.kind === "scalar").map(field => '"'+field.name+'"');
    // Identifiers come exclusively from the checked-in schema and static table list.
    await tx.$queryRawUnsafe(`SELECT ${fields.join(", ")} FROM "${name}" LIMIT 0`);
  }
  const constraints = await tx.$queryRaw`
    SELECT c.conname AS name FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relnamespace = current_schema()::regnamespace AND c.convalidated
    AND (c.contype = 'p' OR (c.contype = 'f' AND c.confrelid = '"User"'::regclass AND c.confdeltype = 'c'))`;
  const names = new Set(constraints.map(row => row.name));
  if (!tables.every(name => names.has(name + "_pkey")) ||
      !tables.slice(0, 3).every(name => names.has(name + "_userId_fkey"))) {
    throw new Error("Security constraints are incomplete");
  }
}

export async function migrate(db) {
  const sql = await readFile(new URL("../prisma/security.sql", import.meta.url), "utf8");
  // This file contains only simple Prisma DDL. The interactive transaction owns BEGIN/COMMIT.
  const statements = sql.replace(/^--.*$/gm, "").split(";").map(s => s.trim()).filter(Boolean);
  if (statements.shift() !== "BEGIN" || statements.pop() !== "COMMIT" ||
      !statements.every(s => /^(CREATE TABLE|CREATE INDEX|ALTER TABLE "[a-zA-Z]+" ADD CONSTRAINT) /.test(s))) {
    throw new Error("Unexpected migration format");
  }
  return db.$transaction(async tx => {
    await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '5s'");
    await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '15s'");
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(1279345483, 17)`;
    const rows = await tx.$queryRaw`
      SELECT table_name AS name FROM information_schema.tables
      WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'`;
    const present = new Set(rows.map(row => row.name));
    if (!base.every(name => present.has(name))) throw new Error("Unexpected database schema");
    const count = tables.filter(name => present.has(name)).length;
    if (count && count !== tables.length) throw new Error("Partial security schema");
    if (!count) {
      for (const statement of statements) await tx.$executeRawUnsafe(statement);
    }
    await verify(tx);
    return count ? "verified" : "applied";
  }, { timeout: 30000 });
}

export async function release(env) {
  if (!production(env)) {
    console.log("Skipping production security migration.");
    return;
  }
  checkDeployment(env);
  if (!env.AUTHENTICATOR_KEY) console.log("Using the existing domain-separated NextAuth key for authenticator encryption.");
  if (!["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "EMAIL_FROM"].every(k => env[k])) {
    console.warn("Password reset delivery requires SMTP configuration.");
  }
  const db = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
  try {
    console.log("LocksAll security schema", await migrate(db));
  } finally {
    await db.$disconnect();
  }
}
