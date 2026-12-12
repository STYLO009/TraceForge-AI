"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Clock, GitBranch, List, Search, Siren, Timeline } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { GlassCard, GlassCardContent } from "@/components/glass/glass-card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, timeAgo } from "@/lib/utils";
import { usePoll } from "@/components/app/use-poll";

type Incident = {
  id: string;
  identifier: string;
  title: string;
  description: string | null;
  severity: string;
  status: string;
  detectedAt: string | null;
  resolvedAt: string | null;
  rootCause: string | null;
  affectedServices: string[];
  simulated: boolean;
  service: { name: string; kind: string } | null;
  latestRun: { status: string; currentNode: string | null } | null;
};

const STATUSES = [
  "ALL",
  "OPEN",
  "INVESTIGATING",
  "AWAITING_APPROVAL",
  "MONITORING",
  "RESOLVED",
  "CLOSED",
];
const SEVERITIES = ["ALL", "SEV-1", "SEV-2", "SEV-3", "SEV-4"];

const SEVERITY_DOT: Record<string, string> = {
  "SEV-1": "bg-danger shadow-[0_0_10px_var(--danger)]",
  "SEV-2": "bg-warning shadow-[0_0_10px_var(--warning)]",
  "SEV-3": "bg-accent shadow-[0_0_10px_var(--accent)]",
  "SEV-4": "bg-fg-subtle",
};

const SEVERITY_RAIL: Record<string, string> = {
  "SEV-1": "from-danger/70",
  "SEV-2": "from-warning/70",
  "SEV-3": "from-accent/70",
  "SEV-4": "from-fg-subtle/60",
};

function IncidentsView() {
  const params = useSearchParams();
  const highlight = params.get("open");
  const reduce = useReducedMotion();

  const [status, setStatus] = useState("ALL");
  const [severity, setSeverity] = useState("ALL");
  const [view, setView] = useState<"list" | "timeline">("timeline");
  const [q, setQ] = useState("");

  const query = useMemo(() => {
    const p = new URLSearchParams("limit=100");
    if (status !== "ALL") p.set("status", status);
    if (severity !== "ALL") p.set("severity", severity);
    if (q.trim()) p.set("q", q.trim());
    return `/api/incidents?${p.toString()}`;
  }, [status, severity, q]);

  const { data, error, reload } = usePoll<{
    incidents: Incident[];
    counts: Record<string, number>;
  }>(query, 30_000);

  const incidents = data?.incidents ?? [];

  const chip = (active: boolean) =>
    cn(
      "relative rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors duration-200",
      active ? "text-white" : "text-fg-muted hover:text-fg",
    );

  return (
    <div className="space-y-5">
      {/* header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="primary">SIMULATED FEED</Badge>
            <Badge variant="outline" className="font-mono">
              {incidents.length} records
            </Badge>
          </div>
          <h1 className="font-display mt-3 text-2xl font-bold tracking-tight text-fg sm:text-3xl">
            Incidents
          </h1>
          <p className="mt-1.5 text-sm text-fg-muted">
            {data ? `${incidents.length} of ${incidents.length} shown` : "Loading…"}
            {" · "}
            every record is labelled with its source (simulated vs live)
          </p>
        </div>

        {/* list / timeline morphing toggle */}
        <div
          className="lg-soft relative flex gap-1 rounded-xl p-1"
          role="group"
          aria-label="View mode"
        >
          {(
            [
              { id: "timeline", label: "Timeline", icon: Timeline },
              { id: "list", label: "List", icon: List },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setView(id)}
              aria-pressed={view === id}
              className={cn("flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold", chip(view === id))}
            >
              {view === id && (
                <motion.span
                  layoutId={reduce ? undefined : "incidents-view-pill"}
                  transition={{ type: "spring", stiffness: 460, damping: 36 }}
                  className="absolute inset-0 -z-10 rounded-lg bg-[linear-gradient(120deg,var(--primary),color-mix(in_srgb,var(--primary) 55%,var(--accent)))] shadow-[0_6px_18px_-10px_var(--glow-violet)]"
                  aria-hidden
                />
              )}
              <Icon className="size-3.5" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
          <Input
            aria-label="Search incidents"
            placeholder="Search title…"
            className="pl-9"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        <div
          className="lg-soft flex max-w-full flex-wrap gap-1 rounded-xl p-1"
          role="group"
          aria-label="Status filter"
        >
          {STATUSES.map((s) => (
            <button
              key={s}
              onClick={() => setStatus(s)}
              aria-pressed={status === s}
              className={cn("relative overflow-hidden rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors", chip(status === s))}
            >
              {status === s && (
                <motion.span
                  layoutId={reduce ? undefined : "status-pill"}
                  transition={{ type: "spring", stiffness: 460, damping: 36 }}
                  className="absolute inset-0 -z-10 rounded-lg bg-[linear-gradient(120deg,var(--primary),color-mix(in_srgb,var(--primary) 55%,var(--accent)))]"
                  aria-hidden
                />
              )}
              {s === "ALL" ? "All" : s.replace(/_/g, " ")}
            </button>
          ))}
        </div>

        <div
          className="lg-soft flex max-w-full flex-wrap gap-1 rounded-xl p-1"
          role="group"
          aria-label="Severity filter"
        >
          {SEVERITIES.map((s) => (
            <button
              key={s}
              onClick={() => setSeverity(s)}
              aria-pressed={severity === s}
              className={cn("relative overflow-hidden rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors", chip(severity === s))}
            >
              {severity === s && (
                <motion.span
                  layoutId={reduce ? undefined : "severity-pill"}
                  transition={{ type: "spring", stiffness: 460, damping: 36 }}
                  className="absolute inset-0 -z-10 rounded-lg bg-[linear-gradient(120deg,var(--primary),color-mix(in_srgb,var(--primary) 55%,var(--accent)))]"
                  aria-hidden
                />
              )}
              {s === "ALL" ? "Any" : s}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-4 py-3 text-sm text-danger animate-fade-in"
        >
          {error}
        </p>
      )}

      {!data ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : incidents.length === 0 ? (
        <GlassCard className="p-10 text-center">
          <Siren className="mx-auto size-9 text-fg-subtle" />
          <p className="font-display mt-3 font-semibold text-fg">No matching incidents</p>
          <p className="mt-1 text-sm text-fg-muted">Try clearing the filters.</p>
        </GlassCard>
      ) : view === "timeline" ? (
        <TimelineList incidents={incidents} highlight={highlight} />
      ) : (
        <GlassCard>
          <GlassCardContent className="p-0">
            <ul className="divide-y divide-border">
              {incidents.map((inc) => (
                <li
                  key={inc.id}
                  className={cn(
                    "flex flex-wrap items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[color-mix(in_srgb,var(--specular)_7%,transparent)]",
                    highlight === inc.id &&
                      "bg-[color-mix(in_srgb,var(--primary)_14%,transparent)] ring-1 ring-inset ring-[color-mix(in_srgb,var(--primary)_35%,transparent)]",
                  )}
                >
                  <span className="font-mono text-xs font-bold text-fg-subtle">{inc.identifier}</span>
                  <Badge variant="severity" value={inc.severity} />
                  <Badge variant="status" value={inc.status} />

                  <div className="min-w-52 flex-1">
                    <p className="truncate text-sm font-medium text-fg" title={inc.title}>
                      {inc.title}
                    </p>
                    <p className="truncate text-xs text-fg-muted">
                      {inc.service?.name ?? inc.affectedServices[0] ?? "—"}
                      {inc.rootCause ? ` · root cause: ${inc.rootCause}` : ""}
                    </p>
                  </div>

                  {inc.latestRun && (
                    <span className="hidden rounded-md bg-surface-3 px-2 py-1 font-mono text-[10px] text-fg-muted sm:inline">
                      agent: {inc.latestRun.status.replace(/_/g, " ").toLowerCase()}
                    </span>
                  )}

                  <span className="text-xs text-fg-subtle">
                    {inc.detectedAt ? timeAgo(inc.detectedAt) : "—"}
                  </span>

                  <Badge variant="outline">{inc.simulated ? "SIMULATED" : "LIVE"}</Badge>
                </li>
              ))}
            </ul>
          </GlassCardContent>
        </GlassCard>
      )}

      <div className="text-right">
        <button
          onClick={reload}
          className="rounded-lg px-2 py-1 text-xs font-semibold text-accent transition-colors hover:bg-[color-mix(in_srgb,var(--accent)_14%,transparent)]"
        >
          Refresh feed
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- timeline */

function TimelineList({
  incidents,
  highlight,
}: {
  incidents: Incident[];
  highlight: string | null;
}) {
  const reduce = useReducedMotion();

  // group by calendar day of detection
  const groups = useMemo(() => {
    const out: Array<{ day: string; items: Incident[] }> = [];
    for (const inc of incidents) {
      const d = inc.detectedAt ? new Date(inc.detectedAt) : null;
      const day = d ? d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) : "Undated";
      const last = out[out.length - 1];
      if (last && last.day === day) last.items.push(inc);
      else out.push({ day, items: [inc] });
    }
    return out;
  }, [incidents]);

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <section key={group.day}>
          <p className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-fg-subtle">
            <Clock className="size-3" aria-hidden />
            {group.day}
            <span className="h-px flex-1 bg-border" aria-hidden />
          </p>

          <ol className="relative space-y-3 pl-7">
            {/* continuous rail */}
            <span
              aria-hidden
              className="absolute bottom-2 left-[9px] top-2 w-px bg-[linear-gradient(180deg,transparent,var(--border-strong)_8%,var(--border-strong)_92%,transparent)]"
            />

            {group.items.map((inc, i) => {
              const isOpen = !["RESOLVED", "CLOSED"].includes(inc.status);
              return (
                <motion.li
                  key={inc.id}
                  initial={reduce ? false : { opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.4, delay: Math.min(i * 0.04, 0.3), ease: [0.22, 1, 0.36, 1] }}
                  className={cn(
                    "relative",
                    highlight === inc.id &&
                      "ring-1 ring-inset ring-[color-mix(in_srgb,var(--primary)_40%,transparent)] rounded-2xl",
                  )}
                >
                  {/* rail node */}
                  <span
                    aria-hidden
                    className={cn(
                      "absolute -left-7 top-5 size-[18px] rounded-full border-[3px] border-bg",
                      SEVERITY_DOT[inc.severity] ?? "bg-fg-subtle",
                      isOpen && "animate-pulse-soft",
                    )}
                  />

                  <Link href={`/incidents?open=${inc.id}`} className="block">
                    <div className="lg-soft group relative overflow-hidden rounded-2xl px-4 py-3.5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--primary)_45%,transparent)] hover:shadow-[0_16px_36px_-24px_var(--glow-violet)]">
                      {/* severity colour bleed on the leading edge */}
                      <span
                        aria-hidden
                        className={cn(
                          "absolute inset-y-0 left-0 w-1 bg-gradient-to-b to-transparent",
                          SEVERITY_RAIL[inc.severity] ?? "from-fg-subtle/60",
                        )}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-fg-subtle">
                          {inc.identifier}
                        </span>
                        <Badge variant="severity" value={inc.severity} />
                        <Badge variant="status" value={inc.status} />
                        <span className="ml-auto font-mono text-[10px] text-fg-subtle">
                          {inc.detectedAt ? timeAgo(inc.detectedAt) : "—"}
                        </span>
                      </div>

                      <p className="mt-1.5 text-sm font-semibold leading-snug text-fg">
                        {inc.title}
                      </p>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              inc.service ? "bg-accent" : "bg-fg-subtle",
                            )}
                            aria-hidden
                          />
                          {inc.service?.name ?? inc.affectedServices[0] ?? "unknown service"}
                        </span>
                        {inc.latestRun && (
                          <span className="inline-flex items-center gap-1.5 font-mono text-[10px]">
                            <GitBranch className="size-3" aria-hidden />
                            agent {inc.latestRun.status.replace(/_/g, " ").toLowerCase()}
                          </span>
                        )}
                        <Badge variant="outline" className="text-[9px]">
                          {inc.simulated ? "SIMULATED" : "LIVE"}
                        </Badge>
                      </div>

                      {inc.rootCause && (
                        <p className="mt-2 rounded-lg bg-[color-mix(in_srgb,var(--primary)_10%,transparent)] px-2.5 py-1.5 text-xs text-fg-muted">
                          <span className="font-semibold text-fg">Root cause: </span>
                          {inc.rootCause}
                        </p>
                      )}
                    </div>
                  </Link>
                </motion.li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

export default function IncidentsPage() {
  return (
    <Suspense fallback={<div className="skeleton h-96 rounded-2xl" />}>
      <IncidentsView />
    </Suspense>
  );
}
