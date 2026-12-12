/** Responsive spot-check: landing + login + dashboard at 375/768/1440. */
import { chromium } from "@playwright/test";

const BASE = process.env.APP_BASE ?? "http://localhost:3001";
const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];

const PAGES = ["/", "/login", "/dashboard", "/incidents"];

let failed = false;

const browser = await chromium.launch();

// authenticate as the seeded demo owner (middleware redirects /dashboard etc.)
const authCtx = await browser.newContext({ viewport: VIEWPORTS[2] });
const authPage = await authCtx.newPage();
await authPage.goto(BASE + "/login", { waitUntil: "load" });
await authPage.fill("#email", "owner@traceforge.dev");
await authPage.fill("#password", "Traceforge!Demo1");
await Promise.all([
  authPage.waitForURL(/\/dashboard/, { timeout: 15_000 }),
  authPage.click('button[type="submit"]'),
]);
const storage = await authCtx.storageState();
await authCtx.close();

for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport: vp, storageState: storage });
  const page = await ctx.newPage();
  for (const path of PAGES) {
    await page.goto(BASE + path, { waitUntil: "load" });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    // horizontal overflow is only tolerated on the desktop viewport (min-w elements)
    const ok = overflow <= 2;
    if (!ok) failed = true;
    console.log(
      `${ok ? "ok" : "FAIL"}: ${path} @ ${vp.width}px -> horizontal overflow ${overflow}px`,
    );
  }
  await ctx.close();
}
await browser.close();

if (failed) process.exit(1);
console.log("\nRESPONSIVE SPOT-CHECK: ALL PASSED");

