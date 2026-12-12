/**
 * Visual QA helper (not part of the test gates): screenshots key pages so the
 * Liquid Glass redesign can be eyeballed. Output: apps/web/.qa/*.png
 */
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import path from "node:path";

const BASE = process.env.APP_BASE ?? "http://localhost:3001";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".qa") + path.sep;

const PAGES = [
  { path: "/", name: "landing" },
  { path: "/login", name: "login" },
  { path: "/dashboard", name: "dashboard" },
  { path: "/incidents", name: "incidents" },
  { path: "/investigate", name: "investigate", wait: 3200 },
  { path: "/explainability", name: "explainability" },
  { path: "/settings", name: "settings" },
  { path: "/twin", name: "twin", wait: 4500 },
];

const fs = await import("node:fs");
fs.mkdirSync(OUT, { recursive: true });

async function login(page) {
  await page.goto(BASE + "/login", { waitUntil: "load" });
  await page.fill("#email", "owner@traceforge.dev");
  await page.fill("#password", "Traceforge!Demo1");
  await Promise.all([
    page.waitForURL(/\/dashboard/, { timeout: 20_000 }).catch(() => {}),
    page.click('button[type="submit"]'),
  ]);
  await page.waitForTimeout(800);
}

const browser = await chromium.launch();

// dark desktop
const dark = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await login(dark);
await dark.evaluate(() => document.documentElement.classList.add("dark"));
await dark.waitForTimeout(600);
for (const p of PAGES) {
  await dark.goto(BASE + p.path, { waitUntil: "load" });
  await dark.waitForTimeout(p.wait ?? 1400);
  await dark.screenshot({ path: `${OUT}${p.name}-dark.png`, fullPage: false });
  console.log(`shot: ${p.name}-dark`);
}

// light desktop
const light = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await login(light);
await light.evaluate(() => document.documentElement.classList.remove("dark"));
await light.waitForTimeout(600);
for (const p of PAGES) {
  await light.goto(BASE + p.path, { waitUntil: "load" });
  await light.waitForTimeout(p.wait ?? 1200);
  await light.screenshot({ path: `${OUT}${p.name}-light.png`, fullPage: false });
  console.log(`shot: ${p.name}-light`);
}

// mobile dark
const mob = await browser.newPage({ viewport: { width: 375, height: 812 } });
await login(mob);
await mob.evaluate(() => document.documentElement.classList.add("dark"));
await mob.waitForTimeout(1400);
await mob.screenshot({ path: `${OUT}dashboard-mobile.png` });
console.log("shot: dashboard-mobile");

await browser.close();
console.log("done ->", OUT);
