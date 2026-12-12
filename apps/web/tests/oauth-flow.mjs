/**
 * OAuth flow e2e (Playwright): clicking an OAuth button must POST to Auth.js
 * and redirect to the provider. Catches the "providers route disagrees with
 * Auth.js's registered providers" bug, which surfaced as GET
 * /api/auth/signin/{id} → UnknownAction → /login?error=Configuration.
 *
 * Requires: server on :3001. Does NOT complete the provider login — it only
 * asserts the hand-off, so it needs no real OAuth credentials.
 */
import { chromium } from "playwright";

const BASE = process.env.APP_BASE ?? "http://localhost:3001";

let passed = 0;
let failed = 0;
function ok(cond, msg) {
  if (cond) {
    passed++;
    console.log(`ok: ${msg}`);
  } else {
    failed++;
    console.log(`FAIL: ${msg}`);
  }
}

const browser = await chromium.launch();
const page = await browser.newPage();

try {
  // --- providers endpoint must agree with what Auth.js can actually do ---
  const providers = await page.request.get(`${BASE}/api/auth/providers`);
  ok(providers.ok(), "GET /api/auth/providers -> 200");
  const plist = await providers.json();
  ok(plist.credentials?.enabled === true, "credentials provider enabled");
  ok(
    typeof plist.google?.enabled === "boolean" &&
      typeof plist.github?.enabled === "boolean",
    "oauth providers reported with boolean enabled",
  );
  // Note: no process.env comparison here — this test process does not load
  // Next's .env files. Endpoint↔Auth.js agreement is proven directly below by
  // the POST/hand-off assertions (a mismatch yields an error redirect).
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });

  // --- each enabled OAuth button must hand off to its provider ---
  for (const [id, host] of [
    ["google", "accounts.google.com"],
    ["github", "github.com"],
  ]) {
    if (!plist[id]?.enabled) {
      console.log(`skip: ${id} not configured`);
      continue;
    }
    const btn = page.getByRole("button", { name: new RegExp(`continue with ${id}`, "i") });
    await btn.waitFor({ state: "visible", timeout: 15000 });

    let postSeen = false;
    let navUrl = "";
    const onRequest = (r) => {
      if (r.method() === "POST" && r.url().includes(`/api/auth/signin/${id}`)) {
        postSeen = true;
      }
    };
    const onNav = (f) => {
      if (f === page.mainFrame()) navUrl = f.url();
    };
    page.on("request", onRequest);
    page.on("framenavigated", onNav);

    // signIn() makes three sequential round-trips (providers → csrf → signin)
    // before redirecting; wait for the actual signals instead of a fixed sleep,
    // which flakes on a cold dev server.
    const postPromise = page
      .waitForRequest(
        (r) => r.method() === "POST" && r.url().includes(`/api/auth/signin/${id}`),
        { timeout: 20000 },
      )
      .catch(() => null);
    await btn.click();
    await postPromise;

    // NB: the predicate receives a URL object — use .href, not string methods.
    await page
      .waitForURL((u) => u.href.includes(host) || u.href.includes("error="), { timeout: 20000 })
      .catch(() => {});
    await page.waitForTimeout(400); // let framenavigated settle
    navUrl = page.url(); // final URL is authoritative

    ok(postSeen, `${id}: click issues POST /api/auth/signin/${id}`);
    ok(
      navUrl.includes(host),
      `${id}: browser handed off to ${host} (got ${navUrl.slice(0, 60)}...)`,
    );
    ok(
      !navUrl.includes("error="),
      `${id}: no error redirect (got ${navUrl.slice(0, 60)}...)`,
    );

    page.off("request", onRequest);
    page.off("framenavigated", onNav);
    // A provider redirect can still be in flight here — don't let the reset
    // navigation abort the whole run with ERR_ABORTED.
    await page
      .goto(`${BASE}/login`, { waitUntil: "networkidle" })
      .catch(() => {});
  }
} finally {
  await browser.close();
}

console.log(`\nOAUTH FLOW: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
