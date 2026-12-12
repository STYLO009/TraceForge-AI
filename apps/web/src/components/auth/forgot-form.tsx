"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Loader2, MailCheck, MailWarning } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

/** POST /api/auth/forgot — always succeeds server-side (no account enumeration). */
export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState<{ devResetUrl?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    setPending(true);
    try {
      const res = await fetch("/api/auth/forgot", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error?.message ?? "Request failed. Please retry.");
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
          <MailCheck className="mt-0.5 size-5 shrink-0 text-success" />
          <div className="text-sm">
            <p className="font-semibold text-success">Check your inbox</p>
            <p className="mt-1 text-fg-muted">
              If an account exists for <strong className="text-fg">{email}</strong>, a reset link
              is on its way. It expires in 1 hour.
            </p>
          </div>
        </div>

        {done.devResetUrl && (
          <div className="rounded-xl border border-border bg-surface-2 p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold text-warning">
              <MailWarning className="size-4" />
              Dev mode — no SMTP configured
            </p>
            <a
              href={done.devResetUrl}
              className="mt-2 block break-all font-mono text-xs text-primary hover:underline"
            >
              {done.devResetUrl}
            </a>
          </div>
        )}

        <Link href="/login">
          <Button variant="secondary" className="w-full">
            <ArrowLeft /> Back to sign in
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && (
        <div role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3.5 py-3 text-sm text-danger">
          {error}
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          className="glass-input"
          type="email"
          autoComplete="email"
          required
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={pending}
        />
      </div>
      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : null}
        {pending ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}
