"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState, Suspense } from "react";
import { AlertTriangle, ArrowRight, Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { OAuthButtons } from "@/components/auth/oauth-buttons";

const ERROR_MESSAGES: Record<string, string> = {
  CredentialsSignin: "Invalid email or password.",
  email_not_verified:
    "Please verify your email first — check your inbox (or the dev link from signup).",
  Configuration: "Authentication is misconfigured. Contact your administrator.",
  AccessDenied: "This account is not allowed to sign in.",
  OAuthAccountNotLinked:
    "An account with this email already exists — sign in with your password instead.",
  OAuthCallback: "Sign-in was cancelled or failed at the provider. Please try again.",
  default: "Sign-in failed. Please try again.",
};

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const error = params.get("error");
  const from = params.get("from") ?? "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setClientError(null);

    if (!email.includes("@") || password.length < 1) {
      setClientError("Enter a valid email and your password.");
      return;
    }

    setPending(true);
    try {
      const res = await signIn("credentials", {
        email,
        password,
        callbackUrl: from,
        redirect: false,
      });
      if (res?.error) {
        setClientError(ERROR_MESSAGES[res.error] ?? ERROR_MESSAGES.default!);
        setPending(false);
        return;
      }
      router.push(from);
      router.refresh();
    } catch {
      setClientError("Network error — please retry.");
      setPending(false);
    }
  }

  const shownError = clientError ?? (error ? (ERROR_MESSAGES[error] ?? ERROR_MESSAGES.default) : null);

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {shownError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[color-mix(in_srgb,var(--warning)_35%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,transparent)] px-3.5 py-3 text-sm text-warning animate-fade-in"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>{shownError}</span>
        </div>
      )}

      <OAuthButtons callbackUrl={from} />

      <div className="space-y-3.5">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@company.com"
            className="glass-input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={pending}
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            placeholder="••••••••"
            className="glass-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={pending}
          />
        </div>
      </div>

      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending ? (
          <>
            <Loader2 className="animate-spin" />
            Signing in…
          </>
        ) : (
          <>
            Sign in
            <ArrowRight />
          </>
        )}
      </Button>

      <p className="flex items-center justify-center gap-1.5 text-xs text-fg-subtle">
        <MailCheck className="size-3.5 text-success" />
        Demo seed account: <code className="font-mono">owner@traceforge.dev</code>
      </p>
    </form>
  );
}

export function LoginFormWrapped() {
  return (
    <Suspense fallback={<div className="skeleton h-64 rounded-xl" />}>
      <LoginForm />
    </Suspense>
  );
}
