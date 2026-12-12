import type { NextAuthConfig } from "next-auth";
import NextAuth, { CredentialsSignin } from "next-auth";
import Google from "next-auth/providers/google";
import GitHub from "next-auth/providers/github";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

/**
 * Auth.js (next-auth v5) configuration.
 *
 * - OAuth (Google/GitHub) + credentials (email/password)
 * - Database adapter stores accounts/users; session strategy is JWT
 *   (required by the Credentials provider in Auth.js).
 * - OAuth providers are only registered when their env vars exist, so the
 *   app boots cleanly without secrets. Never hardcode client ids/secrets.
 */

/** Sign-in error surfaced to /login as ?error=email_not_verified */
class EmailNotVerifiedError extends CredentialsSignin {
  code = "email_not_verified";
}

const credentialsSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
});

export const providers: NextAuthConfig["providers"] = [];

if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
      // Google verifies email ownership, so linking the Google login to an
      // existing same-email account is safe (avoids OAuthAccountNotLinked for
      // users who signed up with a password first).
      allowDangerousEmailAccountLinking: true,
    }),
  );
}

if (process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET) {
  providers.push(
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID,
      clientSecret: process.env.AUTH_GITHUB_SECRET,
      allowDangerousEmailAccountLinking: true,
    }),
  );
}

providers.push(
  Credentials({
    name: "Email and password",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(raw) {
      const parsed = credentialsSchema.safeParse(raw);
      if (!parsed.success) return null;

      const { email, password } = parsed.data;
      const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });

      const fail = async (reason: string) => {
        await prisma.auditLog.create({
          data: {
            action: "auth.login_failed",
            userId: user?.id,
            entity: "user",
            entityId: user?.id,
            meta: { email: email.toLowerCase(), reason },
          },
        });
        return null;
      };

      if (!user || !user.passwordHash || !user.isActive) return fail("unknown_user");
      if (!(await bcrypt.compare(password, user.passwordHash))) return fail("bad_password");

      // Email verification is required before credentials sign-in.
      if (!user.emailVerified) throw new EmailNotVerifiedError();

      await prisma.auditLog.create({
        data: {
          action: "auth.login",
          userId: user.id,
          entity: "user",
          entityId: user.id,
          meta: { method: "credentials" },
        },
      });

      return { id: user.id, email: user.email, name: user.name, image: user.image };
    },
  }),
);

/**
 * Provision a personal workspace (OWNER) for a user on first sign-in.
 *
 * IMPORTANT: this must only run once the user row exists in the database —
 * otherwise the nested `memberships: { create }` violates the
 * `memberships_user_id_fkey` foreign key (Auth.js creates brand-new OAuth
 * users only *after* the `signIn` callback, in `handleLoginOrRegister`).
 */
async function ensureWorkspace(user: { id: string; name?: string | null; email?: string | null }) {
  const existing = await prisma.membership.findFirst({ where: { userId: user.id } });
  if (existing) return;
  const base =
    (user.name ?? user.email?.split("@")[0] ?? "workspace")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "workspace";
  const workspace = await prisma.workspace.create({
    data: {
      name: user.name ? `${user.name}'s workspace` : "My workspace",
      slug: `${base}-${Date.now().toString(36)}`,
      memberships: { create: { userId: user.id, role: "OWNER" } },
    },
  });
  await prisma.auditLog.create({
    data: {
      action: "workspace.create",
      workspaceId: workspace.id,
      userId: user.id,
      entity: "workspace",
      entityId: workspace.id,
      meta: { reason: "first-sign-in" },
    },
  });
}

/**
 * Auth.js builds the account row from the OAuth token response using the
 * RFC 6749 snake_case names (`access_token`, `id_token`, `expires_at`, …),
 * but this schema declares the Prisma fields in camelCase (mapped to
 * snake_case DB columns). `@auth/prisma-adapter` passes the object through
 * verbatim, so without this normalization Prisma rejects the create with
 * "Unknown argument `access_token`" and Auth.js surfaces it as
 * ?error=Configuration on the OAuth callback.
 */
const ACCOUNT_FIELD_ALIASES: Record<string, string> = {
  access_token: "accessToken",
  refresh_token: "refreshToken",
  id_token: "idToken",
  expires_at: "expiresAt",
  token_type: "tokenType",
  session_state: "sessionState",
};

const baseAdapter = PrismaAdapter(prisma);
const adapter: typeof baseAdapter = {
  ...baseAdapter,
  linkAccount(account) {
    const mapped: Record<string, unknown> = { ...account };
    for (const [alias, field] of Object.entries(ACCOUNT_FIELD_ALIASES)) {
      if (alias in mapped) {
        mapped[field] = mapped[alias];
        delete mapped[alias];
      }
    }
    return baseAdapter.linkAccount!(mapped as typeof account);
  },
};

export const authConfig = {
  adapter,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 }, // 7 days
  pages: {
    signIn: "/login",
    error: "/login",
    verifyRequest: "/verify-sent",
  },
  providers,
  trustHost: true,
  callbacks: {
    async signIn({ user }) {
      // Every account (OAuth or credentials) must belong to a workspace.
      // Only provision here when the user row already exists (credentials /
      // returning OAuth users). Brand-new OAuth users are provisioned in
      // `events.createUser`, which fires after Auth.js inserts the row.
      if (!user?.id) return true;
      const dbUser = await prisma.user.findUnique({
        where: { id: user.id },
        select: { id: true },
      });
      if (dbUser) await ensureWorkspace(user);
      return true;
    },
    async jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
      }
      return session;
    },
  },
  events: {
    async createUser({ user }) {
      // Fires after Auth.js inserts the new user row (OAuth first sign-in),
      // so the membership foreign key now resolves. Credentials users are
      // provisioned by /api/auth/register in the same transaction.
      await ensureWorkspace(user);
    },
    async signOut() {
      // Audit written by the sign-out API route (has request context).
    },
  },
} satisfies NextAuthConfig;

const nextAuth = NextAuth(authConfig);

export const { handlers, auth, signIn, signOut } = nextAuth;
