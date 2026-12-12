"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { GlassButton } from "@/components/glass/glass-button";

type ProviderInfo = { id: string; name: string; enabled: boolean; reason?: string };

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path
        fill="currentColor"
        d="M21.35 11.1H12v3.2h5.35c-.5 2.5-2.6 3.9-5.35 3.9a6.2 6.2 0 1 1 0-12.4c1.6 0 3 .6 4.1 1.6l2.3-2.3A9.6 9.6 0 1 0 12 21.6c5.5 0 9.5-3.9 9.5-9.4 0-.4 0-.7-.15-1.1Z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path
        fill="currentColor"
        d="M12 2a10 10 0 0 0-3.16 19.49c.5.1.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.1-1.47-1.1-1.47-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.91-1.3 2.75-1.02 2.75-1.02.55 1.37.2 2.4.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2Z"
      />
    </svg>
  );
}

const ICONS: Record<string, React.ReactNode> = { google: <GoogleIcon />, github: <GitHubIcon /> };

/**
 * OAuth sign-in buttons. Providers are discovered from the API — a provider
 * only appears when its env vars are configured (never hardcoded).
 */
export function OAuthButtons({ callbackUrl = "/dashboard" }: { callbackUrl?: string }) {
  const [providers, setProviders] = useState<ProviderInfo[] | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/providers")
      .then((r) => (r.ok ? r.json() : {}))
      .then((d: Record<string, ProviderInfo>) => {
        if (!alive) return;
        setProviders(Array.isArray(d) ? [] : Object.values(d ?? {}));
      })
      .catch(() => alive && setProviders([]));
    return () => {
      alive = false;
    };
  }, []);

  const oauth = (providers ?? []).filter((p) => p.id !== "credentials" && p.enabled);
  const loading = providers === null;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5">
        {loading ? (
          <>
            <div className="skeleton h-11 rounded-xl" />
            <div className="skeleton h-11 rounded-xl" />
          </>
        ) : oauth.length > 0 ? (
          oauth.map((p) => (
            <GlassButton
              key={p.id}
              variant="secondary"
              sheen={false}
              className="h-11"
              onClick={() => signIn(p.id, { callbackUrl })}
              aria-label={`Continue with ${p.name}`}
            >
              {ICONS[p.id]}
              {p.name}
            </GlassButton>
          ))
        ) : (
          <p className="col-span-2 text-center text-xs leading-relaxed text-fg-subtle">
            OAuth providers are disabled — set AUTH_GOOGLE_ID / AUTH_GITHUB_ID to enable them.
          </p>
        )}
      </div>

      <div className="relative">
        <div className="absolute inset-0 flex items-center" aria-hidden>
          <span className="w-full border-t border-white/50 dark:border-white/10" />
        </div>
        <div className="relative flex justify-center">
          <span className="glass-pill rounded-full border border-white/50 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-widest text-fg-subtle dark:border-white/10">
            or continue with email
          </span>
        </div>
      </div>
    </div>
  );
}
