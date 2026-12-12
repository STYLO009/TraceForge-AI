"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { BrainCircuit, ChevronRight, FileWarning, Layers, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  GlassCard,
  GlassCardContent,
  GlassCardDescription,
  GlassCardHeader,
  GlassCardTitle,
} from "@/components/glass/glass-card";
import { Skeleton } from "@/components/ui/skeleton";
import { usePoll } from "@/components/app/use-poll";
import { cn, timeAgo } from "@/lib/utils";

/**
 * Explainability Studio — SHAP waterfall, feature-importance ranking and a
 * decision-confidence gauge over persisted explanations.
 *
 * Every number comes from /api/predictions (real Postgres rows); nothing is
 * generated client-side. The confidence figure is explicitly derived from the
 * distance to the 0.5 decision threshold and is labelled as such.
 */

type Contribution = { feature: string; value: number; direction?: string };

type Explanation = {
  id: string;
  method: string;
  baseValue: number | null;
  contributions: Contribution[];
  summary: string | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
};

type PredictionRow = {
  id: string;
  modelName: string;
  modelVersion: string;
  score: number;
  isAnomaly: boolean;
  inferenceLatencyMs: number | null;
  features: Record<string, number> | null;
  topFeatures: Array<{ feature: string; importance: number }> | null;
  createdAt: string;
  simulated: boolean;
  service: { id: string; name: string; kind: string } | null;
  incident: { id: string; identifier: string; title: string; severity: string } | null;
  explanation: Explanation | null;
};

type PredictionsResp = {
  predictions: PredictionRow[];
  stats: { anomalyCount: number; totalCount: number; explainedCount: number };
};

/* --------------------------------------------------------------- widgets */

/** Divergence chart: contributions extend left (normal) / right (anomaly). */
function ContributionRow({ feature, value, max }: { feature: string; value: number; max: number }) {
  const reduce = useReducedMotion();
  const pct = max > 0 ? (Math.abs(value) / max) * 100 : 0;
  const positive = value >= 0;
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="truncate font-mono text-fg-muted">{feature}</span>
        <span
          className={cn(
            "font-mono font-semibold",
            positive ? "text-danger" : "text-success",
          )}
        >
          {positive ? "+" : ""}
          {value.toFixed(2)}
        </span>
      </div>
      <div className="relative mt-1.5 h-2.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--glass-2)_90%,transparent)] ring-1 ring-inset ring-border">
        <span
          className="absolute inset-y-0 left-1/2 w-px bg-border-strong"
          aria-hidden
        />
        <motion.span
          className={cn(
            "absolute inset-y-0.5 rounded-full",
            positive
              ? "bg-[linear-gradient(90deg,var(--primary),var(--danger))]"
              : "bg-[linear-gradient(90deg,var(--success),var(--accent))]",
          )}
          style={positive ? { left: "50%" } : { right: "50%" }}
          initial={reduce ? false : { width: 0 }}
          animate={{ width: `${Math.max(2, pct) / 2}%` }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          aria-hidden
        />
      </div>
    </div>
  );
}

/** Circular decision gauge — score with the 0.5 threshold marked. */
function ScoreGauge({ score, isAnomaly }: { score: number; isAnomaly: boolean }) {
  const clamped = Math.max(0, Math.min(1, score));
  const r = 44;
  const circ = 2 * Math.PI * r;
  const colour = isAnomaly ? "var(--danger)" : "var(--success)";
  const confidence = Math.abs(clamped - 0.5) * 2;

  return (
    <div className="flex items-center gap-4">
      <div className="relative size-[112px] shrink-0">
        <svg viewBox="0 0 112 112" className="size-full -rotate-90" aria-hidden>
          <circle
            cx="56"
            cy="56"
            r={r}
            fill="none"
            stroke="var(--glass-2)"
            strokeWidth="9"
          />
          <motion.circle
            cx="56"
            cy="56"
            r={r}
            fill="none"
            stroke={colour}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={circ}
            initial={{ strokeDashoffset: circ }}
            animate={{ strokeDashoffset: circ * (1 - clamped) }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          />
          {/* decision threshold marker at 0.5 */}
          <circle
            cx="56"
            cy="12"
            r="3.4"
            fill="var(--fg-subtle)"
            transform={`rotate(${180} 56 56)`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-2xl font-bold leading-none tabular text-fg">
            {clamped.toFixed(2)}
          </span>
          <span className="mt-1 text-[9px] font-bold uppercase tracking-widest text-fg-subtle">
            score
          </span>
        </div>
      </div>

      <div className="min-w-0 space-y-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-fg-subtle">
            Decision confidence
          </p>
          <p className="font-mono mt-0.5 text-lg font-bold text-fg">
            {(confidence * 100).toFixed(0)}%
          </p>
          <p className="text-[10px] leading-snug text-fg-subtle">
            margin from the 0.5 decision threshold — derived, not model-reported
          </p>
        </div>
        <Badge variant={isAnomaly ? "primary" : "accent"}>
          {isAnomaly ? "FLAGGED AS ANOMALY" : "WITHIN NORMAL RANGE"}
        </Badge>
      </div>
    </div>
  );
}

/** Feature importance ranking: model top-features when present, else |SHAP|. */
function ImportanceChart({
  prediction,
  contributions,
}: {
  prediction: PredictionRow;
  contributions: Contribution[];
}) {
  const reduce = useReducedMotion();
  const modelTop = prediction.topFeatures ?? [];

  const rows =
    modelTop.length > 0
      ? modelTop.map((t) => ({ feature: t.feature, weight: Math.abs(t.importance) }))
      : contributions.map((c) => ({ feature: c.feature, weight: Math.abs(c.value) }));

  const max = rows.reduce((m, r) => Math.max(m, r.weight), 0);
  const total = rows.reduce((s, r) => s + r.weight, 0) || 1;

  if (rows.length === 0) {
    return (
      <p className="py-4 text-center text-sm text-fg-subtle">
        No importance values persisted for this prediction.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-[11px] text-fg-subtle">
        {modelTop.length > 0
          ? `Model-reported feature importance · ${prediction.modelName}@${prediction.modelVersion}`
          : "Derived from |SHAP| contribution magnitude (model reported no importance vector)"}
      </p>
      <div className="space-y-2.5">
        {rows
          .slice(0, 7)
          .sort((a, b) => b.weight - a.weight)
          .map((row, i) => (
            <div key={row.feature}>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="font-mono text-[10px] text-fg-subtle">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="truncate font-mono text-fg-muted">{row.feature}</span>
                </span>
                <span className="font-mono shrink-0 font-semibold text-fg">
                  {((row.weight / total) * 100).toFixed(1)}%
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--glass-2)_90%,transparent)] ring-1 ring-inset ring-border">
                <motion.div
                  className="h-full rounded-full bg-[linear-gradient(90deg,var(--primary),var(--accent))]"
                  initial={reduce ? false : { width: 0 }}
                  animate={{ width: `${max > 0 ? (row.weight / max) * 100 : 0}%` }}
                  transition={{ duration: 0.7, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- studio */

export function ExplainabilityStudio() {
  const { data, error, updatedAt } = usePoll<PredictionsResp>("/api/predictions", 30_000);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const predictions = data?.predictions ?? [];
  const selected = predictions.find((p) => p.id === selectedId) ?? predictions[0] ?? null;

  return (
    <div className="space-y-5">
      {/* header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Badge variant="accent">Explainability Studio</Badge>
          <h1 className="font-display mt-3 text-2xl font-bold tracking-tight text-fg sm:text-3xl">
            Why did the model decide that?
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-fg-muted">
            SHAP contributions, feature importance, decision confidence and evidence for every
            persisted prediction.
          </p>
        </div>
        {data && (
          <div className="flex gap-2">
            <div className="lg-soft rounded-xl px-4 py-2.5 text-center">
              <p className="font-mono text-lg font-bold text-fg">{data.stats.anomalyCount}</p>
              <p className="text-[10px] uppercase tracking-wider text-fg-subtle">anomalies</p>
            </div>
            <div className="lg-soft rounded-xl px-4 py-2.5 text-center">
              <p className="font-mono text-lg font-bold text-fg">{data.stats.explainedCount}</p>
              <p className="text-[10px] uppercase tracking-wider text-fg-subtle">explained</p>
            </div>
          </div>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-4 py-3 text-sm text-danger animate-fade-in"
        >
          {error}
        </p>
      )}

      {!data && !error ? (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      ) : predictions.length === 0 ? (
        <GlassCard className="p-8 text-center">
          <Sparkles className="mx-auto size-8 text-fg-subtle" aria-hidden />
          <p className="mt-3 text-sm font-semibold text-fg">No predictions yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-fg-muted">
            Explanations appear once the detection pipeline scores telemetry
            (Phase 3 training pipeline).
          </p>
        </GlassCard>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          {/* prediction list */}
          <GlassCard className="h-fit">
            <GlassCardHeader>
              <GlassCardTitle>Predictions</GlassCardTitle>
              <GlassCardDescription>Newest first · select to explain</GlassCardDescription>
            </GlassCardHeader>
            <GlassCardContent className="space-y-1.5">
              {predictions.map((p) => {
                const active = selected?.id === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    aria-pressed={active}
                    className={cn(
                      "relative flex w-full items-center justify-between overflow-hidden rounded-xl border px-3 py-2.5 text-left transition-all duration-300",
                      active
                        ? "border-[color-mix(in_srgb,var(--primary)_45%,transparent)] bg-[linear-gradient(120deg,color-mix(in_srgb,var(--primary)_22%,transparent),color-mix(in_srgb,var(--accent)_14%,transparent))] shadow-[0_8px_24px_-16px_var(--glow-violet)]"
                        : "border-border bg-[color-mix(in_srgb,var(--glass-2)_85%,transparent)] hover:border-[color-mix(in_srgb,var(--accent)_40%,transparent)]",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-mono text-xs font-semibold text-fg">
                        {p.service?.name ?? "unknown-service"}
                      </span>
                      <span className="block truncate text-[10px] text-fg-subtle">
                        {p.modelName}@{p.modelVersion} · {timeAgo(p.createdAt)}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 pl-2">
                      {p.explanation ? (
                        <Badge variant="primary">SHAP</Badge>
                      ) : (
                        <Badge>—</Badge>
                      )}
                      <span
                        className={cn(
                          "font-mono text-sm font-bold",
                          p.isAnomaly ? "text-danger" : "text-success",
                        )}
                      >
                        {p.score.toFixed(2)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </GlassCardContent>
          </GlassCard>

          {/* detail */}
          {selected && <PredictionDetail key={selected.id} prediction={selected} />}
        </div>
      )}

      {updatedAt && (
        <p className="text-right text-[10px] text-fg-subtle">
          updated {updatedAt.toLocaleTimeString()}
        </p>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- detail */

function PredictionDetail({ prediction: p }: { prediction: PredictionRow }) {
  const exp = p.explanation;
  const contributions = exp
    ? [...exp.contributions].sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    : [];
  const contributionSum = contributions.reduce((acc, c) => acc + c.value, 0);
  const maxAbs = contributions.reduce((m, c) => Math.max(m, Math.abs(c.value)), 0) || 1;
  const featureEntries = Object.entries(p.features ?? {});

  return (
    <div className="space-y-4">
      {/* summary strip: gauge + model facts */}
      <GlassCard>
        <GlassCardContent className="flex flex-col gap-5 py-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={p.isAnomaly ? "primary" : "default"}>
              {p.isAnomaly ? "ANOMALY" : "NORMAL"}
            </Badge>
            <span className="font-mono text-sm font-semibold text-fg">
              {p.service?.name ?? "unknown-service"}
            </span>
            <Badge variant="outline">
              {p.modelName}@{p.modelVersion}
            </Badge>
            {exp && <Badge variant="primary">{exp.method.toUpperCase()}</Badge>}
            {p.simulated && <Badge variant="accent">SIMULATED</Badge>}
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <ScoreGauge score={p.score} isAnomaly={p.isAnomaly} />
            {p.inferenceLatencyMs != null && (
              <div className="lg-soft rounded-xl px-4 py-3 text-center">
                <p className="font-mono text-xl font-bold text-fg">
                  {p.inferenceLatencyMs.toFixed(1)}
                </p>
                <p className="text-[10px] uppercase tracking-wider text-fg-subtle">ms inference</p>
              </div>
            )}
          </div>
        </GlassCardContent>
      </GlassCard>

      <div className="grid gap-4 xl:grid-cols-2">
        {/* SHAP divergence waterfall */}
        <GlassCard>
          <GlassCardHeader className="flex-row items-center justify-between">
            <div>
              <GlassCardTitle>SHAP contributions</GlassCardTitle>
              <GlassCardDescription>
                {exp?.baseValue != null
                  ? `base value ${exp.baseValue.toFixed(2)} → score ${p.score.toFixed(2)}`
                  : "feature weights toward the decision"}
              </GlassCardDescription>
            </div>
            <BrainCircuit className="size-5 text-primary" aria-hidden />
          </GlassCardHeader>
          <GlassCardContent>
            {exp ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-fg-subtle">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-success" aria-hidden />
                    pushes normal
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    pushes anomaly
                    <span className="size-2 rounded-full bg-danger" aria-hidden />
                  </span>
                </div>

                <div className="space-y-3.5">
                  {contributions.map((c) => (
                    <div key={c.feature}>
                      <ContributionRow feature={c.feature} value={c.value} max={maxAbs} />
                      {c.direction && (
                        <p className="mt-1 text-[10px] text-fg-subtle">{c.direction}</p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs">
                  <span className="text-fg-muted">Σ contributions</span>
                  <span className="font-mono font-semibold text-fg">
                    {exp.baseValue != null
                      ? `${(exp.baseValue + contributionSum).toFixed(2)} = base ${exp.baseValue.toFixed(2)} + ${contributionSum.toFixed(2)}`
                      : contributionSum.toFixed(2)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="py-6 text-center">
                <FileWarning className="mx-auto size-7 text-fg-subtle" aria-hidden />
                <p className="mt-2 text-sm font-semibold text-fg">No explanation persisted</p>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-fg-muted">
                  This prediction was scored without a SHAP explanation attached.
                  Explanations are written by the training pipeline (Phase 5) —
                  the studio only shows what is really stored.
                </p>
              </div>
            )}
          </GlassCardContent>
        </GlassCard>

        <div className="space-y-4">
          {/* feature importance */}
          <GlassCard>
            <GlassCardHeader className="flex-row items-center justify-between">
              <div>
                <GlassCardTitle>Feature importance</GlassCardTitle>
                <GlassCardDescription>
                  Ranked contribution to this decision
                </GlassCardDescription>
              </div>
              <Layers className="size-5 text-accent" aria-hidden />
            </GlassCardHeader>
            <GlassCardContent>
              <ImportanceChart prediction={p} contributions={contributions} />
            </GlassCardContent>
          </GlassCard>

          {/* plain-language summary */}
          {exp?.summary && (
            <GlassCard>
              <GlassCardHeader>
                <GlassCardTitle>Plain-language summary</GlassCardTitle>
              </GlassCardHeader>
              <GlassCardContent>
                <p className="text-sm leading-relaxed text-fg-muted">{exp.summary}</p>
                {exp.meta && (
                  <p className="mt-3 font-mono text-[10px] text-fg-subtle">
                    {Object.entries(exp.meta)
                      .map(([k, v]) => `${k}=${String(v)}`)
                      .join(" · ")}
                  </p>
                )}
              </GlassCardContent>
            </GlassCard>
          )}

          {/* observed feature values */}
          {featureEntries.length > 0 && (
            <GlassCard>
              <GlassCardHeader>
                <GlassCardTitle>Observed feature values</GlassCardTitle>
                <GlassCardDescription>Inputs at inference time</GlassCardDescription>
              </GlassCardHeader>
              <GlassCardContent>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {featureEntries.map(([k, v]) => (
                    <div key={k} className="lg-soft rounded-lg px-2.5 py-2">
                      <p className="truncate font-mono text-[10px] text-fg-subtle" title={k}>
                        {k}
                      </p>
                      <p className="font-mono text-sm font-semibold text-fg">
                        {typeof v === "number" ? v.toLocaleString() : String(v)}
                      </p>
                    </div>
                  ))}
                </div>
              </GlassCardContent>
            </GlassCard>
          )}

          {/* evidence */}
          <GlassCard>
            <GlassCardHeader>
              <GlassCardTitle>Evidence</GlassCardTitle>
            </GlassCardHeader>
            <GlassCardContent className="flex flex-wrap items-center gap-3">
              {p.incident ? (
                <Link href="/incidents" className="inline-flex items-center gap-2">
                  <Badge variant="severity" value={p.incident.severity}>
                    {p.incident.identifier}
                  </Badge>
                  <span className="truncate text-sm text-fg-muted">{p.incident.title}</span>
                  <ChevronRight className="size-3.5 text-fg-subtle" aria-hidden />
                </Link>
              ) : (
                <p className="text-sm text-fg-subtle">Not linked to an incident.</p>
              )}
              <span className="ml-auto text-[10px] text-fg-subtle">
                scored {timeAgo(p.createdAt)}
              </span>
            </GlassCardContent>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
