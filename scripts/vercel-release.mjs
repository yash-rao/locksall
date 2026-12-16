import { release } from "./security-release.mjs";

try {
  await release(process.env);
} catch (error) {
  // Prisma connection errors may contain connection details. Keep build logs free of them.
  const detail = error.constructor === Error ? error.message : error.code || "configuration or database error";
  console.error("LocksAll security release stopped.", detail);
  process.exitCode = 1;
}
