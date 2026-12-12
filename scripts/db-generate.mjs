#!/usr/bin/env node
/**
 * Runs `prisma generate` with Windows-aware error handling.
 *
 * Problem this solves: on Windows the Prisma query-engine DLL
 * (`query_engine-windows.dll.node`) is locked by any process that has
 * loaded the Prisma client — e.g. a running `next dev`. `prisma generate`
 * then fails with `EPERM: operation not permitted, rename ...` which used
 * to fail the whole `bun install` (postinstall), even though the existing
 * generated client is perfectly usable.
 *
 * Behavior:
 *   - success            -> print Prisma output, exit 0
 *   - lock error + client already generated:
 *       --postinstall    -> warn (install must not fail), exit 0
 *       otherwise        -> loud, actionable failure, exit 1
 *                          (an explicit `db:generate` after a schema change
 *                          must never silently keep a stale client)
 *   - any other error    -> print output, exit 1
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const prismaCli = path.join(root, "node_modules", "prisma", "build", "index.js");
const clientEntry = path.join(root, "node_modules", ".prisma", "client", "index.js");
const tolerateLock = process.argv.includes("--postinstall");

const LOCK_PATTERNS = /EPERM|EBUSY|operation not permitted|being used by another process|The process cannot access the file/i;

function runGenerate() {
  return spawnSync(process.execPath, [prismaCli, "generate"], {
    cwd: path.join(root, "apps", "web"),
    encoding: "utf8",
  });
}

function describe(out) {
  return [out.stdout, out.stderr].filter(Boolean).join("\n").trim();
}

let result = runGenerate();

// One quick retry: transient locks (antivirus scanners, mostly) clear fast.
if (result.status !== 0 && LOCK_PATTERNS.test(describe(result))) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 600);
  result = runGenerate();
}

if (result.status === 0) {
  const out = describe(result);
  if (out) console.log(out);
  process.exit(0);
}

const output = describe(result);
const lockError = LOCK_PATTERNS.test(output);
const clientExists = existsSync(clientEntry);

if (lockError && clientExists && tolerateLock) {
  console.warn(
    [
      "[postinstall] prisma generate skipped: query engine is locked by a",
      "running process (likely `next dev`) — keeping the existing generated",
      "client. This is safe; run `bun run db:generate` with the dev server",
      "stopped if you change prisma/schema.prisma.",
    ].join(" "),
  );
  process.exit(0);
}

if (lockError && clientExists) {
  console.error(
    [
      "prisma generate failed: the query engine DLL is locked by a running",
      "process (most likely the dev server).",
      "  -> stop it, run `bun run db:generate`, then restart.",
      "",
      output,
    ].join("\n"),
  );
  process.exit(1);
}

console.error(output || "prisma generate failed with an unknown error.");
process.exit(result.status ?? 1);
