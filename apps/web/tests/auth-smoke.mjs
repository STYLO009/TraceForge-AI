/**
 * Phase 1 e2e auth smoke test (run with node, server must be on :3001).
 * Exercises: register -> email verify -> credentials sign-in -> session -> /api/me.
 */
const BASE = process.env.APP_BASE ?? "http://localhost:3001";
const email = `smoke-${Date.now()}@traceforge.dev`;
const password = "SmokeTest!123";

const cookies = new Map();
function jar(header) {
  for (const part of (header ?? "").split(/,(?=[^=]+=)/)) {
    const [kv] = part.split(";");
    const i = kv.indexOf("=");
    if (i > 0) cookies.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim());
  }
}
function cookieHeader() {
  return [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}
async function call(method, path, body, form = false) {
  const headers = { cookie: cookieHeader() };
  let payload;
  if (body !== undefined) {
    if (form) {
      headers["content-type"] = "application/x-www-form-urlencoded";
      payload = new URLSearchParams(body).toString();
    } else {
      headers["content-type"] = "application/json";
      payload = JSON.stringify(body);
    }
  }
  const res = await fetch(BASE + path, { method, headers, body: payload, redirect: "manual" });
  jar(res.headers.get("set-cookie"));
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* non-json */
  }
  return { status: res.status, json, location: res.headers.get("location") };
}

function assert(cond, msg) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
  console.log("ok:", msg);
}

async function main() {
  // wait for server
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(BASE + "/api/auth/providers");
      if (r.ok) break;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 1000));
    if (i === 29) throw new Error("server not up");
  }

  // 1. register
  let r = await call("POST", "/api/auth/register", { name: "Smoke Tester", email, password });
  assert(r.status === 201 && r.json.ok, `register -> 201 (${r.status})`);

  // 2. duplicate registration rejected
  const dup = await call("POST", "/api/auth/register", { name: "Dup User", email, password });
  assert(dup.status === 409, `duplicate register -> 409 (${dup.status})`);

  // 3. verify email (dev link when no SMTP; otherwise read token from DB)
  let token = r.json.devVerificationUrl
    ? new URL(r.json.devVerificationUrl).searchParams.get("token")
    : null;
  if (!token) {
    const { execSync } = await import("node:child_process");
    const out = execSync(
      `docker compose exec -T postgres psql -U traceforge -d traceforge -t -A -c "select token from verification_tokens where identifier='${email}'"`,
      { cwd: process.cwd() + "/../..", encoding: "utf8" },
    ).trim();
    token = out.split(/\r?\n/).filter(Boolean).pop();
  }
  assert(Boolean(token), "verification token obtained");
  r = await call("POST", "/api/auth/verify", { token });
  assert(r.status === 200 && r.json.ok, `verify -> 200 (${r.status})`);

  // 4. credentials sign-in via Auth.js
  r = await call("GET", "/api/auth/csrf");
  const csrf = r.json.csrfToken;
  assert(Boolean(csrf), "csrf token issued");
  r = await call(
    "POST",
    "/api/auth/callback/credentials",
    { csrfToken: csrf, email, password, callbackUrl: BASE + "/dashboard" },
    true,
  );
  assert(r.status === 302 || r.status === 200, `credentials callback -> ${r.status}`);
  const sessionCookie = [...cookies.keys()].some((k) => k.includes("session-token"));
  assert(sessionCookie, "session cookie set");

  // 5. session + identity
  r = await call("GET", "/api/auth/session");
  assert(r.json?.user?.email === email, "session exposes user");

  r = await call("GET", "/api/me");
  assert(r.status === 200 && r.json.user.email === email, "/api/me returns user");
  assert(r.json.workspaces.length >= 1, "personal workspace auto-provisioned");
  assert(r.json.workspaces[0].role === "OWNER", "owner role granted");

  // 5b. sign in as the seeded demo owner (owns the traceforge-demo workspace data)
  cookies.clear();
  const demoEmail = "owner@traceforge.dev";
  const demoPassword = "Traceforge!Demo1";
  r = await call("GET", "/api/auth/csrf");
  r = await call(
    "POST",
    "/api/auth/callback/credentials",
    { csrfToken: r.json.csrfToken, email: demoEmail, password: demoPassword, callbackUrl: BASE + "/dashboard" },
    true,
  );
  assert(r.status === 302 || r.status === 200, `demo owner sign-in -> ${r.status}`);
  r = await call("GET", "/api/me");
  assert(r.json?.user?.email === demoEmail, "demo owner session active");

  // 5c. data APIs with an authenticated session
  const apiChecks = [
    ["/api/services", (d) => Array.isArray(d.services) && d.services.length >= 8],
    ["/api/incidents", (d) => Array.isArray(d.incidents) && d.incidents.length >= 6 && typeof d.counts === "object"],
    // pointCount decays with time: the seed anchors telemetry to seed-time and
    // the API serves a rolling window, so an absolute threshold (>500) fails
    // a couple of hours after db:seed. Assert non-empty real data instead.
    ["/api/metrics/summary?window=3h", (d) => d.pointCount > 0 && d.metrics.length === 4 && d.simulated === true],
    ["/api/activity", (d) => d.runs.length >= 2 && d.runs[0].executions.length > 0],
    ["/api/predictions/latest", (d) => d.prediction && d.explanation && d.explanation.contributions.length >= 4],
    ["/api/knowledge", (d) => d.docs.length >= 3],
    ["/api/reports", (d) => d.reports.length >= 2],
    ["/api/members", (d) => d.members.length >= 1 && d.canManage === true],
  ];
  for (const [path, check] of apiChecks) {
    r = await call("GET", path);
    assert(r.status === 200 && check(r.json), `${path} -> 200 + shape (${r.status})`);
  }

  // 5c2. investigation timeline + explainability APIs
  r = await call("GET", "/api/agent-runs");
  assert(
    r.status === 200 && r.json.runs.length >= 2 && r.json.canApprove === true,
    `/api/agent-runs -> 200 + runs (${r.status})`,
  );
  const runs = r.json.runs;
  r = await call("GET", `/api/agent-runs/${runs[0].id}`);
  assert(
    r.status === 200 &&
      r.json.run.executions.length >= 6 &&
      r.json.incident &&
      r.json.approval?.status === "PENDING",
    `/api/agent-runs/{id} -> detail + pending approval (${r.status})`,
  );
  const noApprovalRun = runs.find((x) => !x.approval);
  if (noApprovalRun) {
    const dec = await call("POST", `/api/agent-runs/${noApprovalRun.id}/decision`, {
      decision: "APPROVED",
      reason: "smoke",
    });
    assert(
      dec.status === 409 && dec.json?.error?.code === "no_approval",
      `decision without approval -> 409 (${dec.status})`,
    );
  }
  const dec404 = await call(
    "POST",
    "/api/agent-runs/00000000-0000-0000-0000-000000000000/decision",
    { decision: "APPROVED" },
  );
  assert(dec404.status === 404, `decision unknown run -> 404 (${dec404.status})`);
  r = await call("GET", "/api/predictions");
  assert(
    r.status === 200 &&
      Array.isArray(r.json.predictions) &&
      r.json.predictions.length >= 2 &&
      typeof r.json.stats.explainedCount === "number",
    `/api/predictions -> 200 + shape (${r.status})`,
  );

  // 5d. pages render
  const dash = await fetch(BASE + "/dashboard", { headers: { cookie: cookieHeader() }, redirect: "manual" });
  jar(dash.headers.get("set-cookie"));
  const dashHtml = await dash.text();
  assert(dash.status === 200 && dashHtml.includes("Overview"), "/dashboard renders Overview");
  for (const [path, marker] of [
    ["/incidents", "Incidents"],
    ["/knowledge", "Knowledge base"],
    ["/reports", "Reports"],
    ["/settings", "Settings"],
    ["/twin", "digital twin"],
    ["/investigate", "Autonomous investigation timeline"],
    ["/explainability", "Explainability Studio"],
  ]) {
    const page = await fetch(BASE + path, { headers: { cookie: cookieHeader() }, redirect: "manual" });
    const html = await page.text();
    assert(page.status === 200 && html.includes(marker), `${path} renders (${page.status})`);
  }
  const landing = await fetch(BASE + "/");
  const landingHtml = await landing.text();
  assert(
    landing.status === 200 && landingHtml.includes("Explain") && landingHtml.includes("TraceForge"),
    "/ landing renders hero",
  );
  const loginPage = await fetch(BASE + "/login");
  assert((await loginPage.status) === 200, "/login renders");

  // 6. unauthenticated request rejected
  cookies.clear();
  r = await call("GET", "/api/me");
  assert(r.status === 401, `/api/me without session -> 401 (${r.status})`);
  const noAuthInc = await call("GET", "/api/incidents");
  assert(noAuthInc.status === 401, `/api/incidents without session -> 401 (${noAuthInc.status})`);

  // 7. bad password rejected
  r = await call("GET", "/api/auth/csrf");
  const csrf2 = r.json.csrfToken;
  const bad = await call(
    "POST",
    "/api/auth/callback/credentials",
    { csrfToken: csrf2, email, password: "wrong-password-1", callbackUrl: BASE + "/dashboard" },
    true,
  );
  assert(bad.status === 302 || bad.status === 401, `bad password -> ${bad.status}`);
  assert(![...cookies.keys()].some((k) => k.includes("session-token")), "bad password -> no session");

  console.log("\nAUTH + APP SMOKE: ALL PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
