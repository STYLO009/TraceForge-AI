"use client";

import Link from "next/link";
import {
  Activity,
  AlertOctagon,
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  Clock,
  Loader2,
  Radar,
  RefreshCw,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  GlassCard,
  GlassCardContent,
  GlassCardDescription,
  GlassCardHeader,
  GlassCardTitle,
} from "@/components/glass/glass-card";
import { LiquidGlass } from "@/components/glass/liquid-glass";
import { Skeleton } from "@/components/ui/skeleton";
import { Sparkline } from "@/components/charts/sparkline";
import { ShapBar } from "@/components/charts/shap-bar";
import { usePoll } from "@/components/app/use-poll";
import { cn, timeAgo } from "@/lib/utils";

/* ------------------------------------------------------------------ types */

type MetricSummary = {
  metric: string;
  latest: number;
  previous: number;
  deltaPct: number;
  trendPct: number;
  points: Array<[number, number]>;
  count: number;
};

type MetricsResp = {
  window: string;
  metrics: MetricSummary[];
  latestByService: Array<{ serviceId: string; serviceName: string; metric: string; value: number }>;
  simulated: boolean;
  pointCount: number;
};

type ServiceRow = {
  id: string;
  name: string;
  kind: string;
  tier: string;
  status: string;
  incidentCount: number;
  meta: { language?: string; replicas?: number };
};

type IncidentRow = {
  id: string;
  identifier: string;
  title: string;
  severity: string;
  status: string;
  detectedAt: string | null;
  service: { name: string } | null;
  latestRun: { status: string; currentNode: string | null } | null;
};

type ActivityResp = {
  runs: Array<{
    id: string;
    status: string;
    currentNode: string | null;
    tokensUsed: number;
    createdAt: string;
    incident: { identifier: string; title: string; severity: string } | null;
    approvals: Array<{ id: string; status: string; riskLevel: string; actionType: string }>;
    executions: Array<{ node: string; status: string; durationMs: number | null }>;
  }>;
};

type PredictionResp = {
  prediction: {
    modelName: string;
    modelVersion: string;
    score: number;
    inferenceLatencyMs: number | null;
    topFeatures: Array<{ feature: string; importance: number }> | null;
    createdAt: string;
    service: { name: string } | null;
  } | null;
  explanation: {
    method: string;
    baseValue: number | null;
    contributions: Array<{ feature: string; value: number; direction?: string }>;
    summary: string | null;
  } | null;
  stats: { anomalyCount: number; totalCount: number };
  message?: string;
};

/* -------------------------------------------------------------- widgets */

const METRIC_META: Record<string, { label: string; unit: string; accent: string; goodDown?: boolean }> = {
  latency_p99_ms: { label: "p99 latency", unit: "ms", accent: "var(--primary)", goodDown: true },
  error_rate: { label: "error rate", unit: "%", accent: "var(--danger)", goodDown: true },
  cpu_pct: { label: "cpu util", unit: "%", accent: "var(--accent)" },
  rps: { label: "throughput", unit: "rps", accent: "var(--success)" },
};

function formatMetric(metric: string, value: number): string {
  if (metric === "error_rate") return `${(value * 100).toFixed(2)}%`;
  if (metric === "latency_p99_ms") return `${value.toFixed(0)}ms`;
  if (metric === "rps") return value.toFixed(0);
  return `${value.toFixed(1)}%`;
}

const TONE_GLOW: Record<string, string> = {
  primary: "var(--primary)",
  accent: "var(--accent)",
  warning: "var(--warning)",
  danger: "var(--danger)",
  success: "var(--success)",
};

const TONE_TEXT: Record<string, string> = {
  primary: "text-primary",
  accent: "text-accent",
  warning: "text-warning",
  danger: "text-danger",
  success: "text-success",
};

/**
 * KPI slab: glass panel with a soft volumetric glow behind the number, a
 * monospace value and a delta pill. The glow is a static radial (no filter
 * re-evaluation) so it costs nothing per frame.
 */
function KpiCard({
  label,
  value,
  sub,
  icon,
  tone = "primary",
  delta,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  tone?: "primary" | "accent" | "warning" | "danger" | "success";
  delta?: number;
}) {
  const up = (delta ?? 0) >= 0;
  return (
    <GlassCard
      interactive
      className="group relative overflow-hidden p-5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-12 size-36 rounded-full opacity-45 blur-3xl transition-opacity duration-500 group-hover:opacity-70"
        style={{ background: `radial-gradient(closest-side, ${TONE_GLOW[tone]}, transparent)` }}
      />
      <div className="relative z-[1]">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-fg-subtle">
            {label}
          </p>
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-xl",
              "bg-[color-mix(in_srgb,var(--glass-top)_28%,transparent)] ring-1 ring-inset ring-border",
              TONE_TEXT[tone],
            )}
          >
            {icon}
          </span>
        </div>

        <p className="font-mono mt-3 text-[2rem] font-bold leading-none tabular text-fg">
          {value}
        </p>

        <div className="mt-2.5 flex items-center gap-2">
          {delta !== undefined && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ring-1 ring-inset",
                up
                  ? "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-success ring-[color-mix(in_srgb,var(--success)_32%,transparent)]"
                  : "bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] text-danger ring-[color-mix(in_srgb,var(--danger)_32%,transparent)]",
              )}
            >
              {up ? <TrendingUp className="size-2.5" /> : <TrendingDown className="size-2.5" />}
              {up ? "+" : ""}
              {delta}%
            </span>
          )}
          <p className="truncate text-[11px] text-fg-muted">{sub}</p>
        </div>
      </div>
    </GlassCard>
  );
}

/** Small glass tile used inside larger cards. */
function Tile({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "lg-soft rounded-xl p-3.5 transition-colors duration-300 hover:border-[color-mix(in_srgb,var(--accent)_35%,transparent)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/* ------------------------------------------------------------- dashboard */

export function Dashboard() {
  const metrics = usePoll<MetricsResp>("/api/metrics/summary?window=3h");
  const services = usePoll<{ services: ServiceRow[]; openIncidents: number }>("/api/services");
  const incidents = usePoll<{ incidents: IncidentRow[]; counts: Record<string, number> }>(
    "/api/incidents?limit=8",
  );
  const activity = usePoll<ActivityResp>("/api/activity?limit=5");
  const prediction = usePoll<PredictionResp>("/api/predictions/latest");

  const loading =
    !metrics.data && !services.data && !incidents.data && !activity.data && !prediction.data;

  const openCount = incidents.data
    ? (incidents.data.counts.OPEN ?? 0) +
      (incidents.data.counts.INVESTIGATING ?? 0) +
      (incidents.data.counts.AWAITING_APPROVAL ?? 0)
    : null;

  const activeRuns = activity.data?.runs.filter((r) =>
    ["RUNNING", "QUEUED", "AWAITING_APPROVAL"].includes(r.status),
  ).length;

  const p99 = metrics.data?.metrics.find((m) => m.metric === "latency_p99_ms");
  const errRate = metrics.data?.metrics.find((m) => m.metric === "error_rate");

  const pendingApproval = activity.data?.runs.find((r) =>
    r.approvals.some((a) => a.status === "PENDING"),
  );

  const healthy = (services.data?.services ?? []).filter((s) => s.status === "healthy").length;
  const total = services.data?.services.length ?? 0;

  return (
    <div className="space-y-5">
      {/* ------------------------------------------------ cinematic header */}
      <div className="relative overflow-hidden rounded-[26px] px-5 py-5 sm:px-6">
        <span
          aria-hidden
          className="pointer-events-none absolute -left-16 -top-24 size-72 rounded-full opacity-40 blur-3xl"
          style={{ background: "radial-gradient(closest-side, var(--aurora-a), transparent)" }}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -right-20 bottom-[-60%] size-64 rounded-full opacity-35 blur-3xl"
          style={{ background: "radial-gradient(closest-side, var(--aurora-b), transparent)" }}
        />
        <span className="bg-grid pointer-events-none absolute inset-0" aria-hidden />

        <div className="relative z-[1] flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--success)_35%,transparent)] bg-[color-mix(in_srgb,var(--success)_12%,transparent)] px-2.5 py-1 text-[10px] font-bold tracking-wider text-success">
                <span className="size-1.5 rounded-full bg-success animate-pulse-soft" aria-hidden />
                LIVE TELEMETRY
              </span>
              <Badge variant="accent" className="font-mono">
                {metrics.data ? `${metrics.data.pointCount} pts · ${metrics.data.window}` : "…"}
              </Badge>
            </div>

            <h1 className="font-display mt-3 text-3xl font-bold tracking-tight text-fg sm:text-4xl">
              Overview
            </h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-fg-muted">
              <Clock className="size-3.5 shrink-0" aria-hidden />
              {metrics.updatedAt ? `Updated ${timeAgo(metrics.updatedAt)}` : "Loading telemetry…"}
              {metrics.error && <span className="text-danger">· {metrics.error}</span>}
              <span className="text-fg-subtle">
                · {healthy}/{total || "—"} services healthy
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={() => metrics.reload()} aria-label="Refresh data">
              <RefreshCw className={cn(metrics.error && "animate-spin")} />
              Refresh
            </Button>
            <Link href="/investigate">
              <Button>
                Open investigations <ChevronRight />
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* ------------------------------------- approval gate (core promise) */}
      {pendingApproval && (
        <LiquidGlass
          glow="cyan"
          className="animate-fade-in border-[color-mix(in_srgb,var(--warning)_40%,transparent)] p-4"
        >
          <div className="relative z-[1] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--warning)_16%,transparent)] text-warning">
                <ShieldAlert className="size-5" />
              </span>
              <div className="text-sm">
                <p className="font-semibold text-warning">
                  Recovery action awaiting your approval
                </p>
                <p className="mt-0.5 text-fg-muted">
                  {pendingApproval.incident?.identifier}:{" "}
                  <span className="font-mono text-fg">
                    {pendingApproval.approvals.find((a) => a.status === "PENDING")?.actionType}
                  </span>{" "}
                  — nothing executes until a human approves it.
                </p>
              </div>
            </div>
            <Link href="/investigate">
              <Button size="sm">
                Review <ChevronRight />
              </Button>
            </Link>
          </div>
        </LiquidGlass>
      )}

      {/* ------------------------------------------------------- KPI slabs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Open incidents"
          value={openCount !== null ? String(openCount) : "—"}
          sub={`${incidents.data?.counts.RESOLVED ?? 0} resolved · ${incidents.data?.counts.INVESTIGATING ?? 0} investigating`}
          icon={<AlertOctagon className="size-4" />}
          tone={openCount && openCount > 0 ? "danger" : "success"}
        />
        <KpiCard
          label="p99 latency"
          value={p99 ? formatMetric("latency_p99_ms", p99.latest) : "—"}
          sub={p99 ? "vs previous window" : "awaiting telemetry"}
          icon={<Activity className="size-4" />}
          tone="primary"
          delta={p99?.deltaPct}
        />
        <KpiCard
          label="Error rate"
          value={errRate ? formatMetric("error_rate", errRate.latest) : "—"}
          sub={errRate ? "vs previous window" : "awaiting telemetry"}
          icon={<Zap className="size-4" />}
          tone={errRate && errRate.latest > 0.05 ? "warning" : "success"}
          delta={errRate?.deltaPct}
        />
        <KpiCard
          label="Agent runs"
          value={activeRuns != null ? String(activeRuns) : "—"}
          sub={`${activity.data?.runs.length ?? 0} recent · ${prediction.data?.stats.anomalyCount ?? 0} anomalies flagged`}
          icon={<Radar className="size-4" />}
          tone="accent"
        />
      </div>

      {/* --------------------------------------------- trends + topology */}
      <div className="grid gap-4 lg:grid-cols-3">
        <GlassCard className="lg:col-span-2">
          <GlassCardHeader className="flex-row items-center justify-between">
            <div>
              <GlassCardTitle>Telemetry trends</GlassCardTitle>
              <GlassCardDescription>3-hour window · averaged across services</GlassCardDescription>
            </div>
            <Badge variant="primary">SIMULATED</Badge>
          </GlassCardHeader>
          <GlassCardContent>
            {metrics.error && <p className="mb-3 text-sm text-danger">{metrics.error}</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              {(metrics.data?.metrics ?? []).map((m) => {
                const meta = METRIC_META[m.metric] ?? {
                  label: m.metric,
                  unit: "",
                  accent: "var(--primary)",
                };
                const up = m.deltaPct >= 0;
                const bad = meta.goodDown ? up : !up;
                return (
                  <Tile key={m.metric}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-fg-subtle">
                        {meta.label}
                      </p>
                      <span
                        className={cn(
                          "inline-flex items-center gap-0.5 font-mono text-[11px] font-bold",
                          bad ? "text-danger" : "text-success",
                        )}
                      >
                        {up ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                        {up ? "+" : ""}
                        {m.deltaPct}%
                      </span>
                    </div>
                    <p className="font-mono mt-1 text-xl font-bold tabular text-fg">
                      {formatMetric(m.metric, m.latest)}
                    </p>
                    <Sparkline
                      points={m.points}
                      width={240}
                      height={44}
                      stroke={meta.accent}
                      className="mt-2 w-full"
                    />
                  </Tile>
                );
              })}
              {loading &&
                Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-[118px] rounded-xl" />
                ))}
              {!loading && (metrics.data?.metrics.length ?? 0) === 0 && (
                <p className="col-span-full py-6 text-center text-sm text-fg-subtle">
                  No telemetry yet — start the simulator (
                  <code className="font-mono">SIMULATOR_ENABLED=true</code>).
                </p>
              )}
            </div>
          </GlassCardContent>
        </GlassCard>

        <GlassCard>
          <GlassCardHeader className="flex-row items-center justify-between">
            <div>
              <GlassCardTitle>Service topology</GlassCardTitle>
              <GlassCardDescription>
                {services.data?.services.length ?? "—"} services ·{" "}
                {services.data?.openIncidents ?? 0} open incidents
              </GlassCardDescription>
            </div>
            <Link
              href="/twin"
              className="rounded-lg px-2 py-1 text-xs font-semibold text-accent transition-colors hover:bg-[color-mix(in_srgb,var(--accent)_14%,transparent)]"
            >
              3D twin →
            </Link>
          </GlassCardHeader>
          <GlassCardContent>
            <div className="space-y-1.5">
              {(services.data?.services ?? []).map((s) => (
                <div
                  key={s.id}
                  className="lg-soft flex items-center justify-between rounded-lg px-3 py-2 transition-colors duration-300 hover:border-[color-mix(in_srgb,var(--primary)_45%,transparent)]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        s.status === "healthy"
                          ? "bg-success shadow-[0_0_8px_var(--success)]"
                          : s.status === "degraded"
                            ? "bg-warning shadow-[0_0_8px_var(--warning)]"
                            : "bg-danger shadow-[0_0_8px_var(--danger)]",
                      )}
                      aria-hidden
                    />
                    <span className="truncate font-mono text-xs text-fg">{s.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {s.incidentCount > 0 && (
                      <Badge variant="severity" value="SEV-1" className="px-1.5">
                        {s.incidentCount}
                      </Badge>
                    )}
                    <span className="text-[10px] uppercase tracking-wide text-fg-subtle">
                      {s.kind}
                    </span>
                  </div>
                </div>
              ))}
              {loading && Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-9" />)}
            </div>
          </GlassCardContent>
        </GlassCard>
      </div>

      {/* ---------------------------------- activity + alerts + explainability */}
      <div className="grid gap-4 lg:grid-cols-3">
        <GlassCard>
          <GlassCardHeader className="flex-row items-center justify-between">
            <div>
              <GlassCardTitle>Agent activity</GlassCardTitle>
              <GlassCardDescription>LangGraph runs, streamed live</GlassCardDescription>
            </div>
            <Loader2
              className={cn("size-4 text-primary", activeRuns ? "animate-spin" : "opacity-40")}
              aria-hidden
            />
          </GlassCardHeader>
          <GlassCardContent className="space-y-3">
            {(activity.data?.runs ?? []).map((run) => (
              <div key={run.id} className="lg-soft rounded-xl p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-fg">
                    {run.incident?.identifier ?? "run"}
                  </span>
                  <Badge
                    variant="status"
                    value={
                      run.status === "AWAITING_APPROVAL"
                        ? "AWAITING_APPROVAL"
                        : run.status === "COMPLETED"
                          ? "RESOLVED"
                          : "INVESTIGATING"
                    }
                  >
                    {run.status.replace(/_/g, " ")}
                  </Badge>
                </div>
                <p className="mt-1.5 truncate text-xs text-fg-muted" title={run.incident?.title ?? ""}>
                  {run.incident?.title ?? "Investigation run"}
                </p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {run.executions.slice(-5).map((ex, i) => (
                    <span
                      key={`${run.id}-${i}`}
                      title={`${ex.node} · ${ex.durationMs?.toFixed(0) ?? "?"}ms`}
                      className={cn(
                        "rounded-md px-1.5 py-0.5 font-mono text-[9px] font-semibold ring-1 ring-inset",
                        ex.status === "OK"
                          ? "bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-success ring-[color-mix(in_srgb,var(--success)_28%,transparent)]"
                          : ex.status === "RETRY"
                            ? "bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] text-warning ring-[color-mix(in_srgb,var(--warning)_28%,transparent)]"
                            : "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-danger ring-[color-mix(in_srgb,var(--danger)_28%,transparent)]",
                      )}
                    >
                      {ex.node}
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-[10px] text-fg-subtle">
                  {timeAgo(run.createdAt)} · {run.tokensUsed} tokens
                </p>
              </div>
            ))}
            {loading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
            {!loading && (activity.data?.runs.length ?? 0) === 0 && (
              <p className="py-4 text-center text-sm text-fg-subtle">No agent runs yet.</p>
            )}
            <Link href="/investigate" className="block">
              <Button variant="secondary" size="sm" className="w-full">
                Open investigations <ChevronRight />
              </Button>
            </Link>
          </GlassCardContent>
        </GlassCard>

        <GlassCard>
          <GlassCardHeader className="flex-row items-center justify-between">
            <div>
              <GlassCardTitle>Anomaly alerts</GlassCardTitle>
              <GlassCardDescription>Most recent incidents first</GlassCardDescription>
            </div>
            <Link
              href="/incidents"
              className="rounded-lg px-2 py-1 text-xs font-semibold text-accent transition-colors hover:bg-[color-mix(in_srgb,var(--accent)_14%,transparent)]"
            >
              View all →
            </Link>
          </GlassCardHeader>
          <GlassCardContent className="space-y-2.5">
            {(incidents.data?.incidents ?? []).slice(0, 5).map((inc) => (
              <Link
                key={inc.id}
                href={`/incidents?open=${inc.id}`}
                className="lg-soft block rounded-xl p-3 transition-all duration-300 hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--primary)_45%,transparent)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="severity" value={inc.severity} />
                  <Badge variant="status" value={inc.status} />
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs font-medium leading-snug text-fg">
                  {inc.title}
                </p>
                <p className="mt-1 text-[10px] text-fg-subtle">
                  {inc.service?.name ?? "unknown service"} ·{" "}
                  {inc.detectedAt ? timeAgo(inc.detectedAt) : "—"}
                </p>
              </Link>
            ))}
            {loading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20" />)}
            {!loading && (incidents.data?.incidents.length ?? 0) === 0 && (
              <p className="py-4 text-center text-sm text-fg-subtle">
                No incidents — all clear.
              </p>
            )}
          </GlassCardContent>
        </GlassCard>

        <GlassCard>
          <GlassCardHeader className="flex-row items-center justify-between">
            <div>
              <GlassCardTitle>Why is this anomalous?</GlassCardTitle>
              <GlassCardDescription>SHAP contributions on latest alert</GlassCardDescription>
            </div>
            <BrainCircuit className="size-5 text-primary" aria-hidden />
          </GlassCardHeader>
          <GlassCardContent>
            {prediction.data?.prediction ? (
              <div className="space-y-3.5">
                <div className="lg-soft flex items-center justify-between rounded-lg px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs text-fg">
                      {prediction.data.prediction.service?.name}
                    </p>
                    <p className="truncate text-[10px] text-fg-subtle">
                      {prediction.data.prediction.modelName}@
                      {prediction.data.prediction.modelVersion} ·{" "}
                      {prediction.data.prediction.inferenceLatencyMs?.toFixed(1)}ms
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-lg font-bold text-danger">
                      {prediction.data.prediction.score.toFixed(2)}
                    </p>
                    <p className="text-[10px] text-fg-subtle">anomaly score</p>
                  </div>
                </div>

                {prediction.data.explanation ? (
                  <>
                    <div className="space-y-2.5">
                      {prediction.data.explanation.contributions
                        .slice(0, 5)
                        .map((c) => (
                          <ShapBar key={c.feature} feature={c.feature} value={c.value} />
                        ))}
                    </div>
                    <p className="text-xs leading-relaxed text-fg-muted">
                      {prediction.data.explanation.summary}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-fg-subtle">No explanation attached yet.</p>
                )}

                <Link href="/explainability" className="block">
                  <Button variant="secondary" size="sm" className="w-full">
                    Open Explainability Studio <ChevronRight />
                  </Button>
                </Link>
              </div>
            ) : loading ? (
              <div className="space-y-3">
                <Skeleton className="h-14" />
                <Skeleton className="h-20" />
              </div>
            ) : (
              <div className="py-6 text-center">
                <CheckCircle2 className="mx-auto size-8 text-success" />
                <p className="mt-2 text-sm text-fg-muted">
                  {prediction.data?.message ?? "No anomalies flagged yet."}
                </p>
              </div>
            )}
          </GlassCardContent>
        </GlassCard>
      </div>
    </div>
  );
}
