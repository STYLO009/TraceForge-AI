"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Shield, UserPlus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { usePoll } from "@/components/app/use-poll";
import { cn, timeAgo } from "@/lib/utils";

type Member = {
  id: string;
  role: string;
  joinedAt: string;
  user: { id: string; name: string | null; email: string; isActive: boolean };
};

const ROLE_CLS: Record<string, string> = {
  OWNER: "bg-primary-soft text-primary ring-primary/30",
  ADMIN: "bg-accent-soft text-accent ring-accent/30",
  MEMBER: "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-success ring-[color-mix(in_srgb,var(--success)_30%,transparent)]",
  VIEWER: "bg-[color-mix(in_srgb,var(--fg-subtle)_15%,transparent)] text-fg-subtle ring-[color-mix(in_srgb,var(--fg-subtle)_30%,transparent)]",
};

export function SettingsView() {
  const { data, error, reload } = usePoll<{ members: Member[]; canManage: boolean }>(
    "/api/members",
    60_000,
  );
  const me = usePoll<{
    user: { name: string | null; email: string | null; emailVerified: string | null };
    workspaces: Array<{ id: string; name: string; slug: string; role: string }>;
  }>("/api/me", 60_000);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState("MEMBER");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function addMember(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!email.includes("@")) {
      setMsg({ ok: false, text: "Enter a valid email address." });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/members", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ ok: false, text: data.error?.message ?? "Could not add member." });
        return;
      }
      setMsg({ ok: true, text: `Added ${email} as ${role}.` });
      setEmail("");
      reload();
    } catch {
      setMsg({ ok: false, text: "Network error — please retry." });
    } finally {
      setBusy(false);
    }
  }

  const workspace = me.data?.workspaces[0];

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <Badge variant="accent">Workspace & access</Badge>
        <h1 className="font-display mt-3 text-2xl font-bold tracking-tight text-fg sm:text-3xl">Settings</h1>
        <p className="mt-1 text-sm text-fg-muted">
          Workspace, members and role-based access control.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* workspace */}
        <Card>
          <CardHeader>
            <CardTitle>Workspace</CardTitle>
            <CardDescription>All data is isolated per workspace.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {me.data ? (
              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between gap-4 border-b border-border pb-2.5">
                  <dt className="text-fg-muted">Name</dt>
                  <dd className="font-medium text-fg">{workspace?.name}</dd>
                </div>
                <div className="flex justify-between gap-4 border-b border-border pb-2.5">
                  <dt className="text-fg-muted">Slug</dt>
                  <dd className="font-mono text-xs text-fg">{workspace?.slug}</dd>
                </div>
                <div className="flex justify-between gap-4 border-b border-border pb-2.5">
                  <dt className="text-fg-muted">Your role</dt>
                  <dd>
                    <Badge variant="primary">{workspace?.role}</Badge>
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-fg-muted">Data source</dt>
                  <dd>
                    <Badge variant="accent">SIMULATED OTEL</Badge>
                  </dd>
                </div>
              </dl>
            ) : (
              <div className="space-y-2">
                <Skeleton className="h-5" />
                <Skeleton className="h-5" />
                <Skeleton className="h-5" />
              </div>
            )}
          </CardContent>
        </Card>

        {/* account */}
        <Card>
          <CardHeader>
            <CardTitle>Account</CardTitle>
            <CardDescription>Your profile and appearance.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {me.data ? (
              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between gap-4 border-b border-border pb-2.5">
                  <dt className="text-fg-muted">Name</dt>
                  <dd className="font-medium text-fg">{me.data.user.name}</dd>
                </div>
                <div className="flex justify-between gap-4 border-b border-border pb-2.5">
                  <dt className="text-fg-muted">Email</dt>
                  <dd className="font-mono text-xs text-fg">{me.data.user.email}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-fg-muted">Verified</dt>
                  <dd>
                    {me.data.user.emailVerified ? (
                      <span className="flex items-center gap-1 text-xs font-semibold text-success">
                        <CheckCircle2 className="size-3.5" /> verified
                      </span>
                    ) : (
                      <Badge variant="outline">pending</Badge>
                    )}
                  </dd>
                </div>
              </dl>
            ) : (
              <Skeleton className="h-24" />
            )}

            <div className="flex items-center justify-between rounded-lg border border-border bg-surface-2 px-3.5 py-2.5">
              <span className="text-sm text-fg-muted">Appearance</span>
              <ThemeToggle />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* members + RBAC */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Users className="size-4" /> Members & roles
            </CardTitle>
            <CardDescription>
              OWNER &gt; ADMIN &gt; MEMBER &gt; VIEWER — enforced server-side on every request.
            </CardDescription>
          </div>
          {data && (
            <Badge variant="outline">
              {data.members.length} member{data.members.length === 1 ? "" : "s"}
            </Badge>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}

          {!data ? (
            <div className="space-y-2">
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {data.members.map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-3">
                  <span className="flex size-9 items-center justify-center rounded-full bg-surface-3 text-xs font-bold text-fg-muted">
                    {(m.user.name ?? m.user.email)
                      .split(" ")
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-fg">
                      {m.user.name ?? "—"}{" "}
                      {!m.user.isActive && <Badge variant="outline">disabled</Badge>}
                    </p>
                    <p className="truncate text-xs text-fg-subtle">{m.user.email}</p>
                  </div>
                  <span className="hidden text-xs text-fg-subtle sm:block">
                    joined {timeAgo(m.joinedAt)}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset",
                      ROLE_CLS[m.role],
                    )}
                  >
                    {m.role}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {data?.canManage && (
            <form onSubmit={addMember} className="space-y-3 rounded-xl border border-border bg-surface-2 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-fg">
                <UserPlus className="size-4 text-primary" /> Add member
              </p>
              <div className="flex flex-wrap gap-2">
                <div className="min-w-52 flex-1 space-y-1.5">
                  <Label htmlFor="member-email">Email</Label>
                  <Input
                    id="member-email"
                    type="email"
                    placeholder="teammate@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={busy}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="member-role">Role</Label>
                  <select
                    id="member-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    disabled={busy}
                    className="h-10 rounded-lg border border-border bg-surface-2 px-3 text-sm text-fg focus-visible:border-primary focus-visible:outline-none"
                  >
                    <option value="ADMIN">ADMIN</option>
                    <option value="MEMBER">MEMBER</option>
                    <option value="VIEWER">VIEWER</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <Button type="submit" size="sm" disabled={busy}>
                    {busy ? <Loader2 className="animate-spin" /> : <Shield className="size-4" />}
                    Add
                  </Button>
                </div>
              </div>
              {msg && (
                <p
                  role="status"
                  className={cn("text-xs font-medium", msg.ok ? "text-success" : "text-danger")}
                >
                  {msg.text}
                </p>
              )}
              <p className="text-[11px] text-fg-subtle">
                The invited user must already have a TraceForge account (email invites ship in a
                later phase).
              </p>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
