# ============================================================================
# TRACEFORGE AI — Next.js web image (multi-stage, standalone output)
# ============================================================================
FROM node:22-alpine AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @traceforge/web --include-workspace-root --no-audit --no-fund

FROM node:22-alpine AS builder
WORKDIR /repo
COPY --from=deps /repo/node_modules ./node_modules
COPY --from=deps /repo/package.json ./package-lock.json ./
COPY apps/web ./apps/web
# Prisma client must exist before next build (edge runtime routes use it)
RUN cd apps/web && npx prisma generate
RUN cd apps/web && npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
# Non-root user
RUN addgroup -S nextjs && adduser -S nextjs -G nextjs

# Standalone server already contains traced node_modules + prisma engines
COPY --from=builder --chown=nextjs:nextjs /repo/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nextjs /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nextjs /repo/apps/web/public ./apps/web/public
# Prisma CLI + schema for `prisma migrate deploy` on boot
COPY --from=builder --chown=nextjs:nextjs /repo/apps/web/prisma ./apps/web/prisma
COPY --from=builder --chown=nextjs:nextjs /repo/apps/web/node_modules/.bin ./apps/web/node_modules/.bin
COPY --from=builder --chown=nextjs:nextjs /repo/apps/web/node_modules/prisma ./apps/web/node_modules/prisma
COPY --from=builder --chown=nextjs:nextjs /repo/node_modules/prisma ./node_modules/prisma
COPY --from=builder --chown=nextjs:nextjs /repo/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder --chown=nextjs:nextjs /repo/package.json ./package.json

USER nextjs
EXPOSE 3000
ENV PORT=3000 HOSTNAME=0.0.0.0
# Apply pending migrations, then serve
CMD ["sh", "-c", "cd apps/web && npx prisma migrate deploy && cd /app && node apps/web/server.js"]
