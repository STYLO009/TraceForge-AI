# TRACEFORGE AI — Implementation Plan

> **Detect. Investigate. Explain. Resolve.**
> Autonomous incident intelligence platform: anomaly detection → agentic root-cause
> investigation → explainable ML → hybrid RAG evidence → human-approved recovery.

This document is the living implementation checklist. Tasks move from `[ ]` to `[x]`
only after they build, run and pass their tests.

---

## 1. Repository inspection (completed)

The repository contained **design prototypes only** — an export from a canvas tool:

| File | Content |
|---|---|
| `Main.dc.html` | Landing page prototype (hero + bento grid + footer) |
| `Login.dc.html` | Split-screen auth prototype with procedural neural orb |
| `App.dc.html` | Product app prototype (9 views, sidebar shell) |
| `canvas.json` | Artboard layout metadata |
| `_runtime/` | React runtime that executes the prototypes |
| `README.md` | Original export notes (preserved in `design/NOTES.md`) |

These prototypes define the **design language** (glassmorphism, bento grid, violet/cyan
semantic colors, mono chips, 2D canvas orb/twin renderers). They are preserved under
`design/` and translated into production React + Three.js components. All prototype
"sample data" becomes clearly-labelled **simulated telemetry** backed by real services.

**No application code existed. Everything below is built from scratch.**

---

## 2. Architecture

```mermaid
flowchart TB
    subgraph Client["apps/web — Next.js 15 · TS · Tailwind · shadcn/ui · R3F"]
        UI["Pages: Landing · Auth · Command Center · Twin · Studio · XAI · What-If · KB · Reports"]
        SSE1["SSE consumers"]
        BFF["Route Handlers (BFF): auth · workspace RBAC · AI proxy · rate limiting"]
    end

    subgraph AI["apps/ai — FastAPI · LangGraph · scikit-learn/XGBoost · SHAP"]
        AG["LangGraph agent supervisor<br/>Detection→Investigation→RAG→RootCause→Explain→Verify→Resolve→HumanApproval→Report"]
        ML["ML pipeline: IsolationForest · RandomForest · XGBoost<br/>training · eval · versioning · SHAP"]
        RAG["Hybrid RAG: dense + BM25 → RRF → rerank → cited chunks"]
        SIM["Telemetry simulator (OTel-style, SIMULATED)"]
        LLM["Model router: Hugging Face → local llama.cpp → OpenRouter<br/>OpenAI-compatible /api/v1/chat · env-configured failover"]
    end

    subgraph Data["Data layer"]
        PG[("PostgreSQL — Prisma<br/>users · workspaces · incidents · telemetry · predictions · explanations · agent runs · reports · audit")]
        QD[("Qdrant<br/>docs · runbooks · historical incidents · logs")]
    end

    UI --> BFF --> AG
    BFF -->|SSE /api/ai/*| SSE1
    AG --> ML
    AG --> RAG
    AG --> LLM
    SIM --> PG
    ML --> PG
    RAG --> QD
    AG --> PG
    RAG --> PG
```

### Decisions

| Concern | Decision | Rationale |
|---|---|---|
| Monorepo | npm workspaces: `apps/web`, `apps/ai`, `packages/shared` | Separate Next.js from Python AI; share TS types |
| Framework | Next.js 15 App Router (pinned; 16 is current `latest`) | Stability + known async-request semantics |
| Auth | Auth.js v5 (`next-auth@beta`) + Prisma adapter, Google/GitHub/credentials | Spec; OAuth via env vars, never hardcoded |
| Sessions | Database sessions (JWT strategy off) + secure httpOnly cookies | Revocable sessions, audit-friendly |
| AI service | Separate FastAPI process, OpenAPI + SSE | ML/agent deps stay out of Next.js runtime |
| Agent runtime | LangGraph (Python) with checkpointer, structured outputs, retries, human-in-the-loop gate | Spec workflow; persistence + conditional routing |
| LLM backend | **Model router** behind `POST /api/v1/chat`: Hugging Face Inference Providers → local `llama.cpp` GGUF → OpenRouter (order via `LLM_PROVIDER_ORDER`, keys via `HF_TOKEN`/`OPENROUTER_API_KEY`) | One OpenAI-compatible contract; model choice = config; structured 503 when all providers down; keys never logged/echoed |
| DB access (AI) | SQLAlchemy (async) + Prisma-managed schema/migrations (single source of truth) | One migration history; Prisma owns DDL |
| Vector DB | Qdrant, collection per workspace (isolation) | Spec; workspace-level data isolation |
| Streaming | SSE end-to-end (FastAPI → Next.js proxy → EventSource/fetch reader) | Spec; simple, resumable enough for demo |
| Simulated data | Every simulated record carries `simulated: true` + banner in UI | Honesty requirement |
| Rate limiting | Token bucket in-memory (per-IP + per-user) on auth + AI routes | No extra infra; documented limits |
| Secrets | `.env.example` only; runtime reads env; no secret in git | Requirement |

---

## 3. Phases & checklist

### Phase 1 — Architecture, authentication, databases, Docker  **[completed 2026-12-07]**

- [x] Inspect repository, extract design language from prototypes
- [x] Write this implementation plan
- [x] Monorepo scaffold (root workspaces, tsconfig base, lint, .gitignore, .env.example)
- [x] Design exports preserved under `design/`
- [x] Next.js 15 app scaffold (`apps/web`) — production build passes
- [x] Prisma schema: users, accounts, sessions, verification tokens, workspaces,
      memberships (RBAC roles), services, incidents, telemetry points, predictions,
      explanations, agent executions, reports, audit logs, knowledge docs, model registry
- [x] Database migration generated + applied (Docker Postgres `:5434`, migration `20261207175737_init`)
- [x] Auth.js: Google OAuth, GitHub OAuth, credentials (bcrypt), email verification,
      password reset, session hardening, middleware route protection
- [x] Workspace RBAC middleware + audit logging on mutations
- [x] FastAPI skeleton (`apps/ai`) with `/health`, `/ready`, `/version`, request-id + error envelope
- [x] `docker-compose.yml`: postgres, qdrant, web, ai, llm (llama.cpp), migrate/seed jobs
- [x] Dockerfiles (web, ai) + `.env.example` + migration entrypoints
- [x] GitHub Actions CI (lint, typecheck, vitest, pytest, ruff, docker build)
- [x] Seed script (`prisma/seed.ts`): demo workspace, 9 services, 6 incidents, demo owner
- [x] **Gate:** `npm run build` (web) + `pytest` 17/17 (ai) + `vitest` 17/17 (web) + `ruff` clean
      + `docker compose config` valid + **auth e2e smoke 13/13** (`npm run smoke:auth`:
      register → verify → credentials sign-in → session → RBAC workspace → 401 isolation → bad password)

### Phase 2 — Premium frontend & responsive UI  **[completed 2026-12-08]**

- [x] Design tokens: dark `#080B14/#111827/#8B5CF6/#22D3EE`, light `#F8FAFC/#FFFFFF/#6D28D9/#0891B2`,
      Geist + Space Grotesk + JetBrains Mono, glassmorphism, bento grid
- [x] Animated landing page (hero, bento platform grid, how-it-works, principles CTA, footer)
- [x] Sticky header + always-expanded sidebar (no collapse/minimize by design) + structured footer
      (docs/github/contact/privacy/status); mobile keeps an overlay drawer
- [x] Split-screen auth page with procedural 3D neural orb (cursor-reactive, click pulse),
      auth state transitions, verification/reset flows
- [x] App shell: theme toggle, skeletons, micro-interactions, a11y (focus rings, skip link, ARIA)
- [x] Dashboard: live metrics, topology card, agent activity feed, anomaly alerts, SHAP preview
- [x] Incident monitoring table (filters, severity chips), Knowledge base, Reports, Settings pages
- [x] **Gate:** build + typecheck + vitest component tests green; responsive at 375/768/1440

**Phase 2 gate (2026-12-08), all green:**
`bun run build` ✓ · `bun run typecheck` ✓ · `bun run lint` ✓ · `bun run test` 29/29 ✓ ·
`ai:test` pytest 17/17 ✓ · `docker compose config` ✓ · **auth+app smoke 34/34**
(`npm run smoke:auth`: register → verify → sign-in → 8 data APIs → 7 page renders → 401 isolation) ·
**responsive spot-check 12/12** at 375/768/1440 (`bun run smoke:responsive`, Playwright).

**Tooling note — migrated npm → Bun (2026-12-08):**
- `bunfig.toml` sets `linker = "hoisted"` (the isolated/symlink layout breaks Next.js standalone
  output tracing on Windows with `EPERM`).
- Root `package.json`: scripts use `bun run --cwd …`, `trustedDependencies` replaces npm's
  `allowScripts`, `postinstall` runs `prisma generate`.
- Explicit devDeps added because Bun doesn't hoist transitive deps the way npm did:
  `eslint-plugin-react-hooks@5.2.0`, `@next/eslint-plugin-next@15.5.29` (pinned to eslint-config-next
  major), `@types/three`.
- CI web job now uses `oven-sh/setup-bun` + `bun install --frozen-lockfile`.
- **Fixed — `bun install` failed with EPERM on Windows (2026-12-09):** the root `postinstall`
  ran `prisma generate`, which renames `query_engine-windows.dll.node` — locked by any running
  `next dev` → whole install aborted. `postinstall`/`db:generate` now go through
  `scripts/db-generate.mjs`: on a lock error it keeps the existing generated client and warns
  (install exits 0) during postinstall, while an explicit `bun run db:generate` still fails
  loudly with an actionable message (never silently keeps a stale client); other errors surface
  unchanged. Verified: `bun install` exit 0 with dev running ✓, clean generate with dev stopped ✓.
- **Fixed:** Auth.js `getProviders()`/`signIn()` need `/api/auth/providers` to return an object keyed
  by provider id — the previous array shape made every credentials sign-in redirect instead of POST.
- **Fixed:** middleware verified Auth.js's encrypted JWE session tokens with `jose.jwtVerify` (JWS
  only) → everyone was bounced to /login. Now uses `next-auth/jwt` `decode({ token, secret, salt })`
  (salt = cookie name, per Auth.js key derivation).
- Seed now refreshes simulated telemetry on every run so the live 3h window is never empty.
- **Fixed — OAuth `?error=Configuration` on Google/GitHub click (2026-12-08):** the custom
  `/api/auth/providers` route read `process.env` per request while `auth.ts` builds Auth.js's
  `providers` array once at module load — so the route could report Google/GitHub as `enabled`
  when Auth.js didn't have them registered, and `signIn()` then hit a path Auth.js rejects with
  `UnknownAction` (`GET /api/auth/signin/{id}` → `302 /login?error=Configuration`). The route now
  derives `enabled` from the same `providers` array Auth.js serves (`@/lib/auth`, shared module
  instance), so the buttons and Auth.js can never disagree. New e2e gate `bun run smoke:oauth`
  (`apps/web/tests/oauth-flow.mjs`, Playwright) asserts click → POST → provider hand-off for both
  Google and GitHub.

### Phase 3 — Telemetry simulator & ML pipeline  **[in progress]**

- [ ] OTel-style telemetry simulator (9-service microservice topology, incident scenarios,
      seeded + reproducible, clearly labelled SIMULATED) streaming into PostgreSQL
- [ ] Feature engineering from raw telemetry windows (no leakage: split by incident ID)
- [ ] Models: IsolationForest (unsupervised), RandomForest + XGBoost (supervised)
- [ ] Training CLI + evaluation (precision, recall, F1, root-cause ranking accuracy,
      inference latency, memory) + model registry with versions in Postgres
- [ ] Inference API `/api/v1/detect`, `/api/v1/predict` (single + batch) with p95 latency log
- [ ] **Gate:** pytest (preprocessing, no-leakage split, training smoke, inference contract)

### Phase 4 — RAG & LangGraph agents

- [x] **Model router (completed 2026-12-08):** `POST /api/v1/chat` (OpenAI-compatible),
      `GET /api/v1/models`, `GET /api/v1/router/status` — three backends behind one contract:
      **Hugging Face Inference Providers → local llama.cpp → OpenRouter** (failover order from
      `LLM_PROVIDER_ORDER`; providers without keys skipped automatically). 400s don't fail over,
      429/5xx/connection errors do; structured 503 lists per-provider attempts; secrets only from
      env and never echoed. Tests: `tests/test_llm_router.py` (14 cases) — suite 31/31 green.
- [ ] Document ingestion → chunking → embeddings (sentence-transformers) → Qdrant (per-workspace)
- [ ] Hybrid retrieval: dense + lexical (BM25) → RRF fusion → reranking → cited chunks
- [ ] LangGraph state graph: Supervisor → Detection → Investigation → RAG Research →
      Root Cause → Explainability → Verification → Resolution → **Human Approval gate** → Report
- [ ] Checkpointer persistence, conditional routing, tool calling, structured outputs,
      controlled retries, SSE streaming of every node transition
- [ ] API: `POST /api/v1/agents/investigate`, `GET /api/v1/agents/run/{id}/events` (SSE),
      approval endpoints (approve/reject; destructive ops blocked without approval)
- [x] Investigate page (completed 2026-12-08, reads real runs): `GET /api/agent-runs`,
      `GET /api/agent-runs/{id}` (node timeline + incident context), `POST /api/agent-runs/{id}/decision`
      — human approval gate with working Approve/Reject (RBAC `incident.approve`, ADMIN+,
      audit-logged). Launching new runs is wired up with the graph above.
- [ ] **Gate:** pytest (graph routing, approval gate blocks execution, retry policy, RAG citations)

### Phase 5 — Explainable AI & What-If Lab

- [ ] SHAP explanations (TreeExplainer for XGBoost/RF) persisted per prediction
- [x] Explainability Studio page (waterfall bars, plain-language summary, evidence links) —
      completed 2026-12-08 against real `predictions`/`explanations` rows (`GET /api/predictions`)
- [ ] Counterfactual / what-if simulation API (bounded feature edits → new risk + SHAP delta)
- [ ] What-If Lab page (sliders, rollback toggle, predicted risk + delta + attribution diff)
- [ ] **Gate:** pytest (explanation determinism, counterfactual bounds) + UI tests

### Phase 6 — Optimized 3D digital twin  **[completed 2026-12-12]**

- [x] React Three Fiber twin: InstancedMesh nodes (single draw call), shared materials,
      BufferGeometry edges (LineSegments), dynamic import (`lazy` — SSR never needs GL),
      adaptive DPR `[1, 1.75]`, frameloop pauses on hidden tab, explicit disposal,
      reduced-motion → static frame
- [x] Failure-propagation animation from real incident data (BFS staggered wave from the
      highest-severity open incident's service = epicentre, replayable); node selection →
      node inspector panel (kind/tier/replicas/language + incidents) + blast-radius list
- [x] 2D SVG fallback for WebGL-unavailable / reduced-motion (same graph, CSS keyframe wave,
      keyboard-accessible nodes)
- [x] **Gate:** build passes ✓ · typecheck/lint/vitest green ✓ · `/twin` SSR marker
      (`digital twin`) holds ✓ · no per-frame allocation in render loop (pre-allocated
      dummy/colour objects)

**Phase 6 files:** `components/app/topology/{topology-graph,topology-scene,topology-fallback}.ts(x)`,
`components/app/twin-view.tsx`, `app/(app)/twin/page.tsx`.

### Phase 7 — Quantized inference, testing, deployment

- [ ] llama.cpp GGUF 4-bit integration + model download script + quantization dashboard
      (size/quality/latency metrics per quant, registry in Postgres)
- [ ] Context-aware Copilot wired to local LLM (or env-configured provider)
- [ ] Test pyramid: unit (vitest + pytest), integration (API + DB), e2e (Playwright)
- [ ] OpenTelemetry instrumentation (web + ai) + status page
- [ ] Deployment docs (compose prod profile, healthchecks, backups), architecture diagrams
- [ ] **Gate:** full test suite green; `docker compose config` valid; README complete

### Phase 8 — Liquid Glass design system (whole-app redesign)  **[completed 2026-12-12]**

Full visual rewrite to an Apple-inspired **Liquid Glass** language without touching
backend behaviour. Spec lives in `design/LIQUID_GLASS.md` (palette, 4-layer glass stack,
blur budget, motion springs, honesty rules).

- [x] `globals.css` token system: 4-layer optics (tint → volume → 1px rim via
      mask-composite → cursor-tracked specular `--lg-x/--lg-y`), `.lg*` utilities,
      `.ambient` aurora stage, theme-anim wipe, reduced-motion block; legacy utilities kept
- [x] Glass component library `components/glass/`: `LiquidGlass`, `GlassCard`,
      `GlassButton`, `GlassInput`, `GlassNavbar`, `GlassModal`, `GlassFooter`, toast,
      page transitions, ambient backdrop (+ barrel `index.ts`);
      `ui/{button,card,input}.tsx` re-export them so ~20 existing call sites keep imports
- [x] App shell: collapsible floating glass sidebar (`NAV_ITEMS` export preserved,
      localStorage collapse), floating topbar, mobile drawer, page transitions, footer
- [x] Auth restyled (split-screen 3D orb, glass card); Google/GitHub/credentials flows untouched
- [x] Views restyled: dashboard, incidents, investigate, explainability, knowledge, reports,
      settings, copilot; landing (header/hero/bento/how-it-works/principles/footer)
- [x] `/twin` 3D topology (Phase 6) built to the same spec
- [x] Perf: backdrop-filter confined to `.lg-blur` (nav/drawer/modal/auth/toast), Three.js
      lazy-loaded + dpr-clamped + tab-hidden pause, animations transform/opacity-only,
      `prefers-reduced-motion` honoured
- [x] **Gate (2026-12-12), all green:** `typecheck` ✓ · `lint` 0 errors ✓ · `test` 36/36 ✓ ·
      `build` ✓ · **auth+app smoke ALL PASSED** (all SSR markers incl. `digital twin`,
      `Explain`/`TraceForge`) · **responsive 12/12** (0px overflow at 375/768/1440) ·
      **oauth-flow 9/9** (Google + GitHub hand-off) · visual QA screenshots in
      `apps/web/tests/.qa/` (dark/light desktop + mobile, incl. `/twin` and investigate detail)

### CI repair — web image build (npm → Bun)  **[completed 2026-12-12]**

`Build web image` failed on ref `8d92420`: `apps/web/Dockerfile` was still npm-era
(`COPY package.json package-lock.json`, `npm ci`) while the repo locks with `bun.lock`.

- [x] `apps/web/Dockerfile` rewritten multi-stage for Bun: `oven/bun:1.4.2-alpine` binary
      copied into a `node:22-alpine` **deps** stage → `bun install --frozen-lockfile` →
      **builder** (`npx prisma generate`, `next build` standalone) → **tools** (compose
      `migrate`/`seed`) → lean **runner** (316 MB, non-root, `migrate deploy` on boot)
- [x] Builder copies the root manifest + `bun.lock`: Next/Turbopack infers the workspace
      root by searching upward for a lockfile — without it the root became `apps/web`,
      deps are hoisted to `/repo`, and the build died with `Next.js package not found`
- [x] `scripts/docker-prisma-closure.mjs`: walks the installed prisma CLI closure
      (33 packages, dependencies only, fails loudly if unresolvable) for the slim runner,
      and writes a **relative POSIX `.bin/prisma` shim** — bun's absolute symlink pointed
      at `/repo/...` and broke inside the runner image
- [x] `.dockerignore`: `**/.env` / `**/.env.*` — a bare `.env` only matched the context
      root, so `apps/web/.env` (real dev secrets) was being baked into the image
- [x] `docker-compose.yml`: `migrate` / `seed` services now build `target: tools`
- [x] **Gate (2026-12-12), all three CI jobs reproduced locally:** web — `lint` ✓ ·
      `typecheck` ✓ · `test` 36/36 ✓ · `build` ✓; ai — `ruff` ✓ · `pytest` 31/31 ✓;
      docker — web image ✓ · AI image ✓ · `compose config` ✓
- [x] Image validated end-to-end: boots, runs `prisma migrate deploy` via the staged shim,
      serves the standalone server; **auth+app smoke ALL PASSED** and **responsive 12/12**
      against the production container; 0 broken symlinks, 0 `.env` files in the image

---

## 4. Testing strategy

| Layer | Tool | Scope |
|---|---|---|
| Unit (TS) | Vitest + Testing Library | components, lib (rate-limit, sse, rbac, validators) |
| Unit (Py) | pytest | feature windows, split integrity, retrieval fusion, graph routing, approvals |
| Integration | pytest + httpx (FastAPI), vitest + mocked Prisma (BFF) | API contracts, RBAC isolation, SSE shape |
| E2E | Playwright | login → dashboard → investigate → approve → report |
| Build gates | `next build`, `tsc --noEmit`, `ruff`/`mypy`(soft), `docker compose config` | every phase |

## 5. Risks & mitigations

| Risk | Mitigation |
|---|---|
| LLM unreachable (no key, no local server) | Provider returns structured 503; UI shows setup banner; agents never fake output |
| Heavy ML wheels on Windows (torch, shap) | Python 3.12 venv; CPU-only torch; install in background per phase |
| HuggingFace model download blocked | Embedding fallback: deterministic hashing embedder (labelled); tests use it by default |
| Docker Desktop slow/unavailable | Local PG services exist (5432/5433) — credentials via env; compose remains source of truth |
| Scope breadth vs. depth | Functional integration prioritized; every checklist item gated by a build/test |

## 6. Definition of done (global)

1. Every phase gate green before proceeding.
2. No hardcoded secrets, no hardcoded AI answers.
3. Simulated data always labelled (API flag + UI banner).
4. Destructive recovery requires explicit human approval (enforced server-side).
5. README + architecture diagrams + `.env.example` + migrations shipped.
