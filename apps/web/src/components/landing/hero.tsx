"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { GlassButton, GlassCard } from "@/components/glass";
import { cn } from "@/lib/utils";

const STATS = [
  { value: "< 900ms", label: "median detection latency" },
  { value: "10", label: "agent workflow stages" },
  { value: "SHAP", label: "every prediction explained" },
  { value: "0", label: "actions without approval" },
];

/* ------------------------------------------------------------------ terminal
 * A clearly simulated detection stream (always badged SIMULATED). It types
 * itself in on mount; under prefers-reduced-motion it renders statically.
 */
type Seg = { t: string; c: string };

const LOG: Seg[][] = [
  [{ t: "$ traceforge watch --window 5m --simulated", c: "text-fg" }],
  [
    { t: "09:41:02 ", c: "text-fg-subtle" },
    { t: "INFO  ", c: "text-accent" },
    { t: "detector   ", c: "text-primary" },
    { t: "scoring 12 services · Isolation Forest", c: "text-fg-muted" },
  ],
  [
    { t: "09:41:03 ", c: "text-fg-subtle" },
    { t: "WARN  ", c: "text-warning" },
    { t: "checkout   ", c: "text-primary" },
    { t: "p99 2.4s vs baseline 380ms (+530%)", c: "text-fg-muted" },
  ],
  [
    { t: "09:41:03 ", c: "text-fg-subtle" },
    { t: "OPEN  ", c: "text-warning" },
    { t: "supervisor ", c: "text-primary" },
    { t: "INC-2041 · SEV-2 · checkout-api", c: "text-fg-muted" },
  ],
  [
    { t: "09:41:05 ", c: "text-fg-subtle" },
    { t: "INFO  ", c: "text-accent" },
    { t: "investigate", c: "text-primary" },
    { t: "correlated 41 traces · 3 deploys", c: "text-fg-muted" },
  ],
  [
    { t: "09:41:06 ", c: "text-fg-subtle" },
    { t: "INFO  ", c: "text-accent" },
    { t: "research   ", c: "text-primary" },
    { t: "cited runbook rb-114 via hybrid RAG", c: "text-fg-muted" },
  ],
  [
    { t: "09:41:08 ", c: "text-fg-subtle" },
    { t: "CAUSE ", c: "text-primary" },
    { t: "root-cause ", c: "text-primary" },
    { t: "pool exhaustion @ payments-svc · SHAP +0.61", c: "text-fg-muted" },
  ],
  [
    { t: "09:41:09 ", c: "text-fg-subtle" },
    { t: "HOLD  ", c: "text-warning" },
    { t: "approval ", c: "text-primary" },
    { t: "remediation queued — awaiting human sign-off", c: "text-fg-muted" },
  ],
];

const lineLength = (line: Seg[]) => line.reduce((n, s) => n + s.t.length, 0);

const LINE_STARTS: number[] = [];
let cursor = 0;
for (const line of LOG) {
  LINE_STARTS.push(cursor);
  cursor += lineLength(line) + 1;
}
const TOTAL_CHARS = cursor;

function Caret({ reduce }: { reduce: boolean }) {
  return (
    <motion.span
      aria-hidden
      className="ml-px inline-block h-3.5 w-[7px] translate-y-[2px] bg-accent"
      animate={reduce ? { opacity: 1 } : { opacity: [1, 0.15, 1] }}
      transition={
        reduce ? undefined : { repeat: Infinity, duration: 1.05, ease: "easeInOut" }
      }
    />
  );
}

function IncidentTerminal() {
  const reduce = useReducedMotion() ?? false;
  const [typed, setTyped] = useState(0);

  useEffect(() => {
    if (reduce) {
      setTyped(TOTAL_CHARS);
      return;
    }
    setTyped(0);
    const id = window.setInterval(() => {
      setTyped((n) => {
        if (n + 1 >= TOTAL_CHARS) window.clearInterval(id);
        return Math.min(n + 1, TOTAL_CHARS);
      });
    }, 20);
    return () => window.clearInterval(id);
  }, [reduce]);

  const fullText = LOG.map((line) => line.map((s) => s.t).join("")).join("\n");

  return (
    <GlassCard animate={false} className="flex flex-col overflow-hidden p-0">
      <div className="relative z-[1] flex items-center gap-3 border-b border-border px-4 py-2.5">
        <span className="flex items-center gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-danger/70" />
          <span className="size-2.5 rounded-full bg-warning/70" />
          <span className="size-2.5 rounded-full bg-success/70" />
        </span>
        <span className="truncate font-mono text-[11px] text-fg-subtle">
          traceforge · detect stream
        </span>
        <Badge variant="accent" className="ml-auto shrink-0">
          SIMULATED
        </Badge>
      </div>

      {/* full static transcript for assistive tech — the visual copy types in */}
      <p className="sr-only">{fullText}</p>

      <div
        aria-hidden
        className="no-scrollbar relative z-[1] flex-1 overflow-x-auto px-4 py-3 font-mono text-[11px] leading-5 sm:text-xs"
      >
        {LOG.map((line, li) => {
          const start = LINE_STARTS[li];
          const len = lineLength(line);
          const shown = Math.max(0, Math.min(typed - start, len));
          const typingHere = typed >= start && typed < start + len;
          let consumed = 0;
          return (
            <div key={li} className="min-h-5 whitespace-pre">
              {line.map((seg, si) => {
                const visible = Math.max(0, Math.min(shown - consumed, seg.t.length));
                consumed += seg.t.length;
                if (visible <= 0) return null;
                return (
                  <span key={si} className={seg.c}>
                    {seg.t.slice(0, visible)}
                  </span>
                );
              })}
              {typingHere && <Caret reduce={reduce} />}
            </div>
          );
        })}
        <div className="min-h-5 whitespace-pre">
          <span className="text-accent">❯</span>
          {typed >= TOTAL_CHARS && <Caret reduce={reduce} />}
        </div>
      </div>

      <p className="relative z-[1] border-t border-border px-4 py-2 text-[10px] text-fg-subtle">
        Simulated stream — connect an OTLP exporter to watch live telemetry.
      </p>
    </GlassCard>
  );
}

function StatSlab() {
  return (
    <GlassCard animate={false} sheen className="flex flex-col justify-center p-5">
      <dl className="relative z-[1] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2">
        {STATS.map((s, i) => (
          <div
            key={s.label}
            className={cn(
              "border-border px-3 py-3",
              i % 2 === 1 && "border-l",
              i === 2 && "sm:border-l lg:border-l-0",
              i >= 2 && "border-t sm:border-t-0 lg:border-t",
            )}
          >
            <dt className="font-mono text-lg font-bold tabular text-gradient">{s.value}</dt>
            <dd className="mt-1 text-[11px] leading-tight text-fg-subtle">{s.label}</dd>
          </div>
        ))}
      </dl>
    </GlassCard>
  );
}

export function Hero() {
  const reduce = useReducedMotion() ?? false;
  const rise = (delay: number) => ({
    initial: reduce ? {} : { opacity: 0, y: 22 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] as const },
  });

  return (
    <section className="relative overflow-hidden pt-36 pb-20 sm:pt-44">
      {/* backdrop: blueprint grid + violet/cyan aurora (token colour-mix) */}
      <div className="bg-grid pointer-events-none absolute inset-0" aria-hidden />
      <div
        className="pointer-events-none absolute -top-40 left-1/2 h-[540px] w-[840px] -translate-x-1/2 rounded-full opacity-35 blur-[120px]"
        style={{
          background:
            "radial-gradient(closest-side, color-mix(in srgb, var(--primary) 55%, transparent), color-mix(in srgb, var(--accent) 18%, transparent), transparent)",
        }}
        aria-hidden
      />

      <div className="relative mx-auto max-w-6xl px-4 text-center sm:px-6">
        <motion.a
          {...rise(0)}
          href="#platform"
          className="mx-auto inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full border border-primary/30 bg-primary-soft px-3.5 py-1.5 text-xs font-semibold text-primary transition-colors hover:border-primary/50 hover:bg-primary/15"
        >
          <Sparkles className="size-3.5" aria-hidden />
          Agentic RCA with human-in-the-loop recovery
          <ArrowRight className="size-3.5" aria-hidden />
        </motion.a>

        <motion.h1
          {...rise(0.08)}
          className="font-display mx-auto mt-6 max-w-4xl text-balance text-4xl font-bold leading-[1.05] tracking-tight text-fg sm:text-6xl"
        >
          Detect. Investigate.
          <br />
          <span className="text-gradient">Explain. Resolve.</span>
        </motion.h1>

        <motion.p
          {...rise(0.16)}
          className="mx-auto mt-6 max-w-2xl text-balance text-base leading-relaxed text-fg-muted sm:text-lg"
        >
          TraceForge AI is an autonomous incident intelligence platform — anomaly detection,
          multi-agent root-cause investigation, SHAP explainability and hybrid RAG evidence,
          with an approval gate before anything touches production.
        </motion.p>

        <motion.div {...rise(0.24)} className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <Link href="/signup">
            <GlassButton size="lg">
              Launch workspace
              <ArrowRight />
            </GlassButton>
          </Link>
          <Link href="#how-it-works">
            <GlassButton size="lg" variant="secondary">
              See the agent pipeline
            </GlassButton>
          </Link>
        </motion.div>

        {/* glass console: refracting stat slab + live-looking simulated stream */}
        <motion.div
          {...rise(0.36)}
          className="mx-auto mt-14 grid max-w-5xl gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.25fr)]"
        >
          <StatSlab />
          <IncidentTerminal />
        </motion.div>
      </div>
    </section>
  );
}
