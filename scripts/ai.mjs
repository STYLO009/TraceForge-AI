#!/usr/bin/env node
/**
 * Cross-platform runner for the AI service venv.
 *
 *   node scripts/ai.mjs dev     -> uvicorn app.main:app --reload --port 8000
 *   node scripts/ai.mjs test    -> pytest -q
 *   node scripts/ai.mjs lint    -> ruff check .
 *   node scripts/ai.mjs <args>  -> pass-through, e.g. scripts/ai.mjs pytest tests -k health
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const venvPython = path.join(
  root,
  "apps",
  "ai",
  ".venv",
  process.platform === "win32" ? "Scripts" : "bin",
  process.platform === "win32" ? "python.exe" : "python",
);

if (!existsSync(venvPython)) {
  console.error(
    `[ai] venv not found at ${venvPython}\n` +
      `     create it with: py -3.12 -m venv apps/ai/.venv && apps/ai/.venv/Scripts/python -m pip install -r apps/ai/requirements.txt`,
  );
  process.exit(1);
}

const cmd = process.argv[2] ?? "dev";
const rest = process.argv.slice(3);

const variants = {
  dev: ["-m", "uvicorn", "app.main:app", "--reload", "--port", "8000", "--app-dir", "apps/ai"],
  test: ["-m", "pytest", "-q", "apps/ai/tests"],
  lint: ["-m", "ruff", "check", "apps/ai"],
};

const args = variants[cmd] ?? rest;
if (!variants[cmd] && rest.length === 0) {
  console.error(`[ai] unknown command "${cmd}". Use: dev | test | lint | <pass-through args>`);
  process.exit(2);
}

const res = spawnSync(venvPython, args, {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, PYTHONPATH: path.join(root, "apps", "ai") },
});
process.exit(res.status ?? 1);
