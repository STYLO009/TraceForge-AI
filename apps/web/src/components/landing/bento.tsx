"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  BrainCircuit,
  DatabaseZap,
  GitBranch,
  Layers,
  LineChart,
  Network,
  Radar,
  ShieldCheck,
  Sparkles,
  TimerReset,
  Workflow,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { GlassCard } from "@/components/glass";
import { cn } from "@/lib/utils";

type Tone = "violet" | "cyan" | "emerald";

type Feature = {
  icon: React.ReactNode;
  tone: Tone;
  title: string;
  body: string;
  href?: string;
  span?: string;
  tag?: string;
  hero?: boolean;
};

/** Icon chips ride the three brand tokens — never literal colours. */
const TONE_CHIP: Record<Tone, string> = {
  violet: "bg-primary-soft text-primary ring-primary/25",
  cyan: "bg-accent-soft text-accent ring-accent/25",
  emerald: "bg-success/10 text-success ring-success/25",
};

/* Static simulated signal bars for the hero cell (no animation). */
const BARS = [30, 46, 38, 60, 42, 74, 54, 88, 62, 48, 68, 92, 70, 52, 80, 60, 44, 76, 56, 86, 64, 42, 78, 50];

const HERO_CHIPS = ["Isolation Forest", "Random Forest", "XGBoost", "rolling z-score"];

const FEATURES: Feature[] = [
  {
    icon: <Radar className="size-5" />,
    tone: "violet",
    title: "Real-time anomaly detection",
    body: "Isolation Forest, Random Forest and XGBoost score live telemetry windows continuously — every point labelled as simulated until you connect real OTLP exporters.",
    span: "sm:col-span-2 md:col-span-2 lg:col-span-2 lg:row-span-2",
    tag: "Phase 3",
    href: "/dashboard",
    hero: true,
  },
  {
    icon: <Workflow className="size-5" />,
    tone: "cyan",
    title: "Autonomous investigation",
    body: "A Supervisor agent orchestrates Detection → Investigation → Research → Root Cause → Verification → Resolution, streaming every node transition over SSE.",
    span: "sm:col-span-2",
    tag: "LangGraph",
    href: "/investigate",
  },
  {
    icon: <BrainCircuit className="size-5" />,
    tone: "violet",
    title: "Explainability Studio",
    body: "SHAP values, feature importance and counterfactuals for every prediction.",
    tag: "SHAP",
    href: "/explainability",
  },
  {
    icon: <Layers className="size-5" />,
    tone: "cyan",
    title: "Hybrid RAG evidence",
    body: "Dense + BM25 retrieval, RRF fusion and reranking — answers cite their chunks.",
    tag: "Qdrant",
    href: "/knowledge",
  },
  {
    icon: <ShieldCheck className="size-5" />,
    tone: "emerald",
    title: "Approval-gated recovery",
    body: "Destructive remediation NEVER executes without explicit human approval. Every decision is audited.",
    span: "sm:col-span-2 md:col-span-1",
    tag: "HITL",
    href: "/investigate",
  },
  {
    icon: <Network className="size-5" />,
    tone: "violet",
    title: "3D digital twin",
    body: "A live, explorable three.js topology of your services, dependencies and blast radius.",
    tag: "Three.js",
    href: "/twin",
  },
  {
    icon: <TimerReset className="size-5" />,
    tone: "cyan",
    title: "Historical replay",
    body: "Scrub through past incidents frame by frame — what the agents saw, when they saw it.",
    href: "/incidents",
  },
  {
    icon: <LineChart className="size-5" />,
    tone: "emerald",
    title: "What-If lab",
    body: "Perturb features and watch the model respond — counterfactuals before you commit.",
    href: "/what-if",
  },
  {
    icon: <DatabaseZap className="size-5" />,
    tone: "cyan",
    title: "Knowledge ingestion",
    body: "Runbooks, postmortems and logs become citable, workspace-isolated vector memory.",
    span: "md:col-span-2 lg:col-span-1",
    href: "/knowledge",
  },
  {
    icon: <GitBranch className="size-5" />,
    tone: "violet",
    title: "Model registry",
    body: "Versioned models with precision/recall/F1, root-cause ranking and latency telemetry.",
    href: "/models",
  },
  {
    icon: <Sparkles className="size-5" />,
    tone: "emerald",
    title: "Context-aware Copilot",
    body: "Ask about any incident in plain language — grounded in your telemetry and docs.",
    span: "sm:col-span-2 md:col-span-1",
    href: "/copilot",
  },
  {
    icon: <Activity className="size-5" />,
    tone: "violet",
    title: "AI incident reports",
    body: "Auto-generated postmortems with timeline, evidence and cited root cause.",
    href: "/reports",
  },
];

export function Bento() {
  const reduce = useReducedMotion() ?? false;

  return (
    <section id="platform" className="relative scroll-mt-24 py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="primary">The platform</Badge>
          <h2 className="font-display mt-4 text-3xl font-bold tracking-tight text-fg sm:text-4xl">
            One workspace for the entire incident lifecycle
          </h2>
          <p className="mt-3 text-fg-muted">
            Detection, investigation, explanation, evidence and recovery — wired together, not
            stitched together.
          </p>
        </div>

        <div className="mt-12 grid gap-4 grid-flow-row-dense sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={reduce ? {} : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.5, delay: (i % 4) * 0.06, ease: [0.22, 1, 0.36, 1] }}
              whileHover={reduce ? undefined : { y: -1.5, scale: 1.015 }}
              className={cn("group h-full", f.span)}
            >
              <GlassCard
                animate={false}
                className="flex h-full flex-col overflow-hidden p-5 group-hover:[--lg-hi:1.5]"
              >
                <div className="relative z-[1] flex h-full flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset",
                        TONE_CHIP[f.tone],
                      )}
                    >
                      {f.icon}
                    </span>
                    {f.tag && <Badge variant="accent">{f.tag}</Badge>}
                  </div>

                  <h3 className="font-display mt-4 text-[15px] font-semibold text-fg">
                    {f.title}
                  </h3>
                  <p className="mt-1.5 flex-1 text-sm leading-relaxed text-fg-muted">{f.body}</p>

                  {f.hero && (
                    <>
                      <div
                        className="no-scrollbar mt-4 flex gap-1.5 overflow-x-auto"
                        aria-hidden
                      >
                        {HERO_CHIPS.map((chip) => (
                          <span
                            key={chip}
                            className="lg-soft shrink-0 rounded-full px-2.5 py-1 font-mono text-[10px] text-fg-muted"
                          >
                            {chip}
                          </span>
                        ))}
                      </div>
                      <div
                        className="mt-4 flex h-14 items-end gap-1"
                        aria-hidden
                      >
                        {BARS.map((h, bi) => (
                          <span
                            key={bi}
                            style={{ height: `${h}%` }}
                            className="flex-1 rounded-full bg-gradient-to-t from-primary/25 to-accent/70"
                          />
                        ))}
                      </div>
                    </>
                  )}

                  {f.href && (
                    <Link
                      href={f.href}
                      className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                      aria-label={`Open ${f.title}`}
                    >
                      Open <span aria-hidden>→</span>
                    </Link>
                  )}
                </div>
              </GlassCard>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
