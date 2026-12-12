#!/usr/bin/env node
/**
 * Stages the production dependency closure of the `prisma` CLI into a
 * standalone directory for the slim web runner image.
 *
 * Why this exists: the runner image needs `npx prisma migrate deploy` at boot
 * but must NOT carry the full 1 GB workspace node_modules (dev deps: next
 * build tooling, vitest, playwright, eslint, ...). Prisma's CLI is a bundle,
 * yet it still requires a handful of real packages at runtime
 * (@prisma/engines, @prisma/config → effect/c12/...). Hand-enumerating that
 * closure breaks on every dependency upgrade, so this script WALKS the
 * installed tree instead and fails loudly if anything is unresolvable.
 *
 * Usage:  node scripts/docker-prisma-closure.mjs <staging-dir>
 * Output: <staging-dir>/node_modules/**  (+ .bin/prisma entry)
 *
 * The walk is deterministic: dependencies only (never devDependencies),
 * nearest-node_modules first (nested copies win), then the workspace root.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rootNM = path.join(root, "node_modules");
const staging = process.argv[2];
if (!staging) {
  console.error("usage: node scripts/docker-prisma-closure.mjs <staging-dir>");
  process.exit(1);
}
const stageNM = path.resolve(root, staging, "node_modules");

/** @type {Set<string>} package names already staged */
const seen = new Set();
let stagedCount = 0;

function readPkg(dir) {
  const file = path.join(dir, "package.json");
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

/** Resolve `name` the way Node would from `fromDir`, falling back to the root. */
function resolvePkg(name, fromDir) {
  let dir = fromDir;
  for (;;) {
    const candidate = path.join(dir, "node_modules", name);
    if (existsSync(path.join(candidate, "package.json"))) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  const atRoot = path.join(rootNM, name);
  if (existsSync(path.join(atRoot, "package.json"))) return atRoot;
  return null;
}

function stage(name, fromDir) {
  if (seen.has(name)) return;
  const dir = resolvePkg(name, fromDir);
  if (!dir) {
    console.error(
      `[prisma-closure] cannot resolve "${name}" (required from ${fromDir}) — ` +
        `the prisma runtime closure changed; update scripts/docker-prisma-closure.mjs.`,
    );
    process.exit(1);
  }
  seen.add(name);

  const pkg = readPkg(dir);
  if (!pkg) {
    console.error(`[prisma-closure] ${dir}/package.json is unreadable`);
    process.exit(1);
  }

  // Depth-first over production dependencies before copying so failures surface
  // with the full require chain in the message.
  for (const dep of Object.keys(pkg.dependencies ?? {})) {
    stage(dep, dir);
  }

  const target = path.join(stageNM, name);
  mkdirSync(path.dirname(target), { recursive: true });
  cpSync(dir, target, { recursive: true });
  stagedCount++;
}

stage("prisma", rootNM);

// The runner invokes the CLI through `npx prisma`, which executes the
// node_modules/.bin shim. Never copy bun's own symlink verbatim: inside the
// builder it points ABSOLUTELY at /repo/node_modules/... and breaks as soon
// as the staged tree is copied into the runner image at /app. Write a
// portable POSIX sh shim with a relative path instead (shebang required so
// npx can exec it).
mkdirSync(path.join(stageNM, ".bin"), { recursive: true });
writeFileSync(
  path.join(stageNM, ".bin", "prisma"),
  '#!/bin/sh\nexec node "$(dirname "$0")/../prisma/build/index.js" "$@"\n',
  { mode: 0o755 },
);

console.log(
  `[prisma-closure] staged ${stagedCount} packages into ${path.relative(root, stageNM)}`,
);
