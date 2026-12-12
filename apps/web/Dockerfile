# ============================================================================
# TRACEFORGE AI — Next.js web image (multi-stage, standalone output)
#
# Package manager: Bun — the repo locks dependencies with `bun.lock`
# (lockfileVersion 2). There is NO package-lock.json; never use `npm ci`.
# Install with Bun, build with Node, serve with Node.
# ============================================================================
FROM oven/bun:1.4.2-alpine AS bunbin

# ---------------------------------------------------------------------------
# deps: lockfile-exact install (dev deps included — the builder needs them).
# node:22-alpine provides `node` for the root postinstall (prisma generate);
# the bun binary comes from the official alpine image (musl build).
# ---------------------------------------------------------------------------
FROM node:22-alpine AS deps
# Same placeholders as .github/workflows/ci.yml — prisma generate reads these.
ENV DATABASE_URL=postgresql://ci:ci@localhost:5432/ci \
    DIRECT_URL=postgresql://ci:ci@localhost:5432/ci
WORKDIR /repo
COPY --from=bunbin /usr/local/bin/bun /usr/local/bin/bun
COPY package.json bun.lock bunfig.toml ./
COPY apps/web/package.json apps/web/package.json
# The root postinstall (`node scripts/db-generate.mjs --postinstall`) runs
# `prisma generate` with cwd=apps/web, so schema + script must exist first.
COPY scripts ./scripts
COPY apps/web/prisma ./apps/web/prisma
RUN bun install --frozen-lockfile

# ---------------------------------------------------------------------------
# builder: prisma generate + `next build` (Node runtime, standalone output).
# ---------------------------------------------------------------------------
FROM node:22-alpine AS builder
# Build-time placeholders (never real secrets) — mirrors the CI web job.
ENV DATABASE_URL=postgresql://ci:ci@localhost:5432/ci \
    DIRECT_URL=postgresql://ci:ci@localhost:5432/ci \
    AUTH_SECRET=ci-only-secret-not-a-real-key-0000000000000000 \
    AUTH_URL=http://localhost:3000 \
    APP_URL=http://localhost:3000 \
    AI_SERVICE_TOKEN=ci-only-token-not-a-real-key-0000000000000000 \
    NEXT_TELEMETRY_DISABLED=1 \
    CI=true
WORKDIR /repo
# Root manifest + lockfile are REQUIRED here: Next (Turbopack) infers the
# workspace root by searching upward from cwd for a lockfile. Without
# bun.lock it would treat apps/web as the root and fail with
# "Next.js package not found" (deps are hoisted to /repo/node_modules).
COPY package.json bun.lock bunfig.toml ./
COPY --from=deps /repo/node_modules ./node_modules
COPY apps/web ./apps/web
COPY scripts ./scripts
# Prisma client must exist before next build (edge runtime routes use it)
RUN cd apps/web && npx prisma generate
RUN cd apps/web && npm run build
# Stage the prisma CLI's runtime closure for the slim runner image
# (scripts/docker-prisma-closure.mjs walks the installed tree; fails loudly
# if a dependency becomes unresolvable).
RUN node scripts/docker-prisma-closure.mjs .runner-modules

# ---------------------------------------------------------------------------
# tools: one-shot tooling image for compose `migrate` / `seed`
# (build.target: tools — full workspace, prisma CLI + tsx available offline).
# ---------------------------------------------------------------------------
FROM builder AS tools
CMD ["sh", "-c", "cd apps/web && npx prisma migrate deploy"]

# ---------------------------------------------------------------------------
# runner: lean production image — traced standalone server + prisma closure.
# ---------------------------------------------------------------------------
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
# Non-root user
RUN addgroup -S nextjs && adduser -S nextjs -G nextjs

# Standalone server already contains traced node_modules + prisma engines
COPY --from=builder --chown=nextjs:nextjs /repo/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nextjs /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nextjs /repo/apps/web/public ./apps/web/public
# Prisma CLI (runtime closure, see scripts/docker-prisma-closure.mjs) + schema
# for `prisma migrate deploy` on boot
COPY --from=builder --chown=nextjs:nextjs /repo/.runner-modules/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nextjs /repo/apps/web/prisma ./apps/web/prisma
COPY --from=builder --chown=nextjs:nextjs /repo/package.json ./package.json

USER nextjs
EXPOSE 3000
ENV PORT=3000 HOSTNAME=0.0.0.0
# Apply pending migrations, then serve
CMD ["sh", "-c", "cd apps/web && npx prisma migrate deploy && cd /app && node apps/web/server.js"]
