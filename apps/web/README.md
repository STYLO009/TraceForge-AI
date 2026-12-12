# @traceforge/web

Next.js 15 (App Router, TypeScript, Tailwind v4) frontend + API layer for
**TraceForge AI** — Detect. Investigate. Explain. Resolve.

## Commands

Run from the repo root (Bun is the package manager):

```bash
bun install          # also runs `prisma generate` via postinstall
bun run dev          # dev server on http://localhost:3001
bun run build        # production build (Turbopack)
bun run start        # serve the production build on :3001
bun run lint         # eslint
bun run typecheck    # tsc --noEmit
bun run test         # vitest (unit + component tests)
bun run smoke:auth   # e2e smoke against a running server on :3001
bun run smoke:responsive  # Playwright 375/768/1440 overflow check
bun run db:seed      # idempotent demo seed (workspace, services, incidents, telemetry)
```

> Ports: web **3001**, Postgres **5434**, Qdrant **6333** (see root `.env.example`).

## Layout

```
src/
  app/
    page.tsx              # animated landing page
    login|signup|forgot-password|reset-password|verify-email|verify-sent
    (app)/                # authenticated shell: dashboard, incidents, twin,
                           # investigate, explainability, what-if, knowledge,
                           # reports, models, copilot, settings
    api/                  # Auth.js routes + workspace-scoped data APIs
  components/
    landing/  auth/  app/  ui/  charts/  theme/  brand/
  lib/                    # auth, prisma, rbac, workspace ctx, validation,
                           # rate-limit, audit, email, utils
prisma/                   # schema, migrations, seed
tests/                    # auth-smoke.mjs, responsive-check.mjs
```

## Data APIs (all workspace-scoped, 401 without a session)

`GET /api/services` · `/api/incidents` · `/api/metrics/summary` · `/api/activity` ·
`/api/predictions/latest` · `/api/knowledge` · `/api/reports` · `/api/members`
(`POST /api/members` requires `member.manage`).

Telemetry rows are **SIMULATED** until the OpenTelemetry pipeline lands (Phase 3);
every response carries `simulated` / `dataSource` flags and the UI labels them.

## Auth

Auth.js v5 (JWT sessions, encrypted JWE cookies): credentials + optional Google/GitHub
(enabled only when `AUTH_GOOGLE_ID`/`AUTH_GITHUB_ID` exist), email verification,
password reset, first-sign-in personal workspace provisioning. Demo seed login:

```
owner@traceforge.dev / Traceforge!Demo1
```
