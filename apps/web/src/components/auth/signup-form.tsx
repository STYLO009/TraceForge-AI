"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, CheckCircle2, Loader2, MailWarning } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { OAuthButtons } from "@/components/auth/oauth-buttons";

type SignupResult = {
  ok?: boolean;
  message?: string;
  devVerificationUrl?: string;
  devTransport?: boolean;
  error?: { code: string; message: string; details?: Array<{ message: string }> };
};

export function SignupForm() {
  const [form, setForm] = useState({ name: "", email: "", password: "", workspaceName: "" });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<SignupResult | null>(null);

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (form.name.trim().length < 2) return setError("Please enter your name.");
    if (!form.email.includes("@")) return setError("Enter a valid email address.");
    if (form.password.length < 8)
      return setError("Password must be at least 8 characters.");
    if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])/.test(form.password))
      return setError("Password needs an uppercase letter, a lowercase letter and a number.");

    setPending(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          workspaceName: form.workspaceName.trim() || undefined,
        }),
      });
      const data: SignupResult = await res.json();
      if (!res.ok) {
        setError(data.error?.message ?? "Registration failed. Please retry.");
        setPending(false);
        return;
      }
      setDone(data);
    } catch {
      setError("Network error — please retry.");
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-5 animate-fade-up" role="status">
        <div className="flex items-start gap-3 rounded-xl border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] p-4">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
          <div className="text-sm">
            <p className="font-semibold text-success">Account created</p>
            <p className="mt-1 text-fg-muted">
              We sent a verification link to <strong className="text-fg">{form.email}</strong>.
              Click it to activate your workspace.
            </p>
          </div>
        </div>

        {done.devVerificationUrl && (
          <div className="rounded-xl border border-border bg-surface-2 p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold text-warning">
              <MailWarning className="size-4" />
              Dev mode — no SMTP configured
            </p>
            <p className="mt-1 text-fg-muted">
              Open this link directly to verify (hidden in production):
            </p>
            <a
              href={done.devVerificationUrl}
              className="mt-2 block break-all font-mono text-xs text-primary hover:underline"
            >
              {done.devVerificationUrl}
            </a>
          </div>
        )}

        <Button className="w-full" size="lg" onClick={() => (window.location.href = "/login")}>
          Continue to sign in <ArrowRight />
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3.5 py-3 text-sm text-danger animate-fade-in"
        >
          {error}
        </div>
      )}

      <OAuthButtons callbackUrl="/dashboard" />

      <div className="space-y-3.5">
        <div className="space-y-1.5">
          <Label htmlFor="name">Full name</Label>
          <Input
            id="name"
            className="glass-input"
            autoComplete="name"
            required
            placeholder="Ada Lovelace"
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            disabled={pending}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email">Work email</Label>
          <Input
            id="email"
            className="glass-input"
            type="email"
            autoComplete="email"
            required
            placeholder="you@company.com"
            value={form.email}
            onChange={(e) => set("email", e.target.value)}
            disabled={pending}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            className="glass-input"
            type="password"
            autoComplete="new-password"
            required
            placeholder="8+ chars, mixed case, number"
            value={form.password}
            onChange={(e) => set("password", e.target.value)}
            disabled={pending}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="workspace">Workspace name <span className="text-fg-subtle">(optional)</span></Label>
          <Input
            id="workspace"
            className="glass-input"
            placeholder="Acme SRE"
            value={form.workspaceName}
            onChange={(e) => set("workspaceName", e.target.value)}
            disabled={pending}
          />
        </div>
      </div>

      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending ? (
          <>
            <Loader2 className="animate-spin" />
            Creating account…
          </>
        ) : (
          <>
            Create account
            <ArrowRight />
          </>
        )}
      </Button>

      <p className="text-center text-xs leading-relaxed text-fg-subtle">
        By continuing you agree to the{" "}
        <Link href="/terms" className="underline hover:text-fg-muted">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline hover:text-fg-muted">
          Privacy Policy
        </Link>
        .
      </p>
    </form>
  );
}
