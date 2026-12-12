import { NextResponse } from "next/server";
import { providers as registered } from "@/lib/auth";

export const runtime = "nodejs";

type ProviderInfo = {
  id: string;
  name: string;
  type: string;
  enabled: boolean;
  reason?: string;
};

/**
 * GET /api/auth/providers — which sign-in methods are configured.
 *
 * Shape is the Auth.js standard: an object keyed by provider id
 * (`signIn()`/`getProviders()` index it directly).
 *
 * `enabled` is derived from the SAME `providers` array Auth.js serves, not
 * from `process.env` — env can be reloaded while a module-level array stays
 * cached, and a disagreement here makes `signIn()` POST to a provider Auth.js
 * doesn't know, which Auth.js rejects with `UnknownAction`.
 */
/**
 * `Provider` is a union that includes a factory function form, which has no
 * `id` — narrow to the object form before reading it.
 */
const registeredIds = new Set(
  registered.flatMap((p) => (typeof p === "object" && p && "id" in p ? [p.id] : [])),
);

const all: ProviderInfo[] = [
  {
    id: "google",
    name: "Google",
    type: "oauth",
    enabled: registeredIds.has("google"),
    reason: "Set AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET to enable.",
  },
  {
    id: "github",
    name: "GitHub",
    type: "oauth",
    enabled: registeredIds.has("github"),
    reason: "Set AUTH_GITHUB_ID / AUTH_GITHUB_SECRET to enable.",
  },
  {
    id: "credentials",
    name: "Email and password",
    type: "credentials",
    enabled: registeredIds.has("credentials"),
  },
];

export async function GET() {
  const providers: Record<string, ProviderInfo> = Object.fromEntries(
    all.map((p) => [p.id, p]),
  );
  return NextResponse.json(providers);
}
