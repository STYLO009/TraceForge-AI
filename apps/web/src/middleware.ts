import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { decode } from "next-auth/jwt";

/**
 * Edge middleware — lightweight session presence check.
 * (No Prisma on the edge: full identity + RBAC checks happen in server
 * components and route handlers via `auth()`.)
 *
 * Auth.js v5 issues encrypted session tokens (JWE, key derived from
 * AUTH_SECRET via HKDF), so we use Auth.js's own `decode` — raw
 * `jose.jwtVerify` cannot decrypt them.
 */

const SESSION_COOKIE = "authjs.session-token";
const SECURE_SESSION_COOKIE = "__Secure-authjs.session-token";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/twin",
  "/investigate",
  "/explainability",
  "/incidents",
  "/what-if",
  "/knowledge",
  "/reports",
  "/settings",
  "/models",
  "/copilot",
];

const AUTH_PAGES = ["/login", "/signup", "/forgot-password", "/reset-password"];

async function hasValidSession(req: NextRequest): Promise<boolean> {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return false;
  const name = req.cookies.has(SECURE_SESSION_COOKIE)
    ? SECURE_SESSION_COOKIE
    : SESSION_COOKIE;
  const token = req.cookies.get(name)?.value;
  if (!token) return false;
  try {
    // Auth.js derives the encryption key from (secret, salt=cookie name)
    const payload = await decode({ token, secret, salt: name });
    return Boolean(payload?.sub);
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const isAuthPage = AUTH_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!isProtected && !isAuthPage) return NextResponse.next();

  const session = await hasValidSession(req);

  if (isProtected && !session) {
    const url = new URL("/login", req.url);
    url.searchParams.set("from", pathname);
    return NextResponse.redirect(url);
  }

  if (isAuthPage && session) {
    return NextResponse.redirect(new URL("/dashboard", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/twin/:path*",
    "/investigate/:path*",
    "/explainability/:path*",
    "/incidents/:path*",
    "/what-if/:path*",
    "/knowledge/:path*",
    "/reports/:path*",
    "/settings/:path*",
    "/models/:path*",
    "/copilot/:path*",
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password",
  ],
};
