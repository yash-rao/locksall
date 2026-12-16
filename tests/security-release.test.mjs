import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { production, checkDeployment, migrate, release } from "../scripts/security-release.mjs";

const target = {
  VERCEL: "1", VERCEL_ENV: "production", VERCEL_GIT_REPO_OWNER: "yash-rao",
  VERCEL_GIT_REPO_SLUG: "locksall", VERCEL_GIT_COMMIT_REF: "main",
  NEXTAUTH_URL: "https://app.example.test", NEXTAUTH_SECRET: "test-only", DATABASE_URL: "unused",
};

test("only the production branch can migrate", async () => {
  assert.equal(production({}), false);
  assert.equal(production(target), true);
  await release({ ...target, VERCEL_ENV: "preview" });
  checkDeployment(target);
  for (const overrides of [
    { VERCEL_GIT_COMMIT_REF: "dev" }, { VERCEL_GIT_REPO_OWNER: "fork" },
    { DATABASE_URL: "" }, { NEXTAUTH_SECRET: "" },
  ]) assert.throws(() => checkDeployment({ ...target, ...overrides }));
});

test("migration serializes concurrent releases and refuses partial schemas", {
  skip: process.env.LOCKSALL_TEST_LOCAL !== "1",
}, async t => {
  const url = new URL(process.env.DATABASE_URL);
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
  const db = new PrismaClient();
  t.after(() => db.$disconnect());
  // Clean up each disposable schema, including on assertion failures.
  for (const partial of [true, false]) {
    const schema = "test_release_" + crypto.randomUUID().replaceAll("-", "");
    await db.$executeRawUnsafe('CREATE SCHEMA "' + schema + '"');
    url.searchParams.set("schema", schema);
    const client = new PrismaClient({ datasourceUrl: url.href });
    try {
      for (const name of ["User","Card","AuditEvent","EarlyAccessLead","PasswordResetToken"]) {
        await client.$executeRawUnsafe(`CREATE TABLE "${name}" (id TEXT PRIMARY KEY)`);
      }
      await client.$executeRaw`INSERT INTO "User" (id) VALUES ('existing')`;
      if (partial) {
        await client.$executeRaw`CREATE TABLE "Passkey" (id TEXT PRIMARY KEY)`;
        await assert.rejects(migrate(client), /Partial security schema/);
        const [row] = await client.$queryRaw`SELECT to_regclass('"LoginSession"')::text AS name`;
        assert.equal(row.name, null);
      } else {
        const runs = await Promise.all([migrate(client), migrate(client)]);
        assert.deepEqual(runs.sort(), ["applied", "verified"]);
        assert.equal(await migrate(client), "verified");
        await client.$executeRaw`ALTER TABLE "Passkey" RENAME COLUMN "counter" TO "unexpected"`;
        await assert.rejects(migrate(client));
      }
      assert.deepEqual(await client.$queryRaw`SELECT id FROM "User"`, [{ id: "existing" }]);
    } finally {
      await client.$disconnect();
      await db.$executeRawUnsafe('DROP SCHEMA "' + schema + '" CASCADE');
    }
  }
});
