"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, Gauge, Lock, TestTube2 } from "lucide-react";
import { GlassButton, GlassCard } from "@/components/glass";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const PRINCIPLES = [
  {
    icon: <Lock className="text-primary" />,
    title: "Explainable by default",
    body: "No black boxes: SHAP contributions, evidence citations and agent reasoning are attached to every conclusion.",
  },
  {
    icon: <TestTube2 className="text-accent" />,
    title: "Reproducible ML",
    body: "Fixed seeds, incident-level train/test splits (no leakage) and versioned artifacts in the model registry.",
  },
  {
    icon: <Gauge className="text-success" />,
    title: "Local-first inference",
    body: "llama.cpp serves quantized GGUF models on your hardware. Your incidents never leave your network.",
  },
  {
    icon: <CheckCircle2 className="text-warning" />,
    title: "Humans hold the keys",
    body: "RBAC + audit logs + an immutable approval gate between an agent's intent and production.",
  },
];

const TILE_TONES = [
  "text-primary ring-primary/25 bg-primary-soft",
  "text-accent ring-accent/25 bg-accent-soft",
  "text-success ring-success/25 bg-success/10",
  "text-warning ring-warning/25 bg-warning/10",
];

export function Principles() {
  const reduce = useReducedMotion() ?? false;

  return (
    <section id="principles" className="relative scroll-mt-24 overflow-hidden py-20">
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        {/* soft aurora glow sitting behind the glass panel */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="absolute left-1/2 top-1/2 h-[460px] w-[880px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-45 blur-[110px]"
            style={{
              background:
                "radial-gradient(closest-side, color-mix(in srgb, var(--primary) 60%, transparent), color-mix(in srgb, var(--accent) 24%, transparent), transparent)",
            }}
          />
        </div>

        <motion.div
          initial={reduce ? {} : { opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        >
          <GlassCard animate={false} className="relative overflow-hidden p-8 sm:p-12">
            <div className="relative z-[1] grid gap-10 lg:grid-cols-2">
              <div>
                <Badge variant="primary">Principles</Badge>
                <h2 className="font-display mt-4 text-3xl font-bold tracking-tight text-fg sm:text-4xl">
                  Built for trust, not just speed
                </h2>
                <p className="mt-3 max-w-md text-fg-muted">
                  Incident response is where AI needs the strongest guarantees. TraceForge is
                  engineered around four of them.
                </p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <Link href="/signup">
                    <GlassButton size="lg">
                      Create your workspace
                      <span aria-hidden>→</span>
                    </GlassButton>
                  </Link>
                  <Link href="/docs/architecture">
                    <GlassButton size="lg" variant="secondary">
                      Read the architecture
                    </GlassButton>
                  </Link>
                </div>
              </div>

              <ul className="grid gap-4 sm:grid-cols-2">
                {PRINCIPLES.map((p, i) => (
                  <motion.li
                    key={p.title}
                    initial={reduce ? {} : { opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.45, delay: i * 0.08 }}
                    className="lg-soft rounded-xl p-4"
                  >
                    <span
                      className={cn(
                        "flex size-9 items-center justify-center rounded-lg ring-1 ring-inset",
                        TILE_TONES[i],
                      )}
                    >
                      {p.icon}
                    </span>
                    <h3 className="font-display mt-3 text-sm font-semibold text-fg">{p.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-fg-muted">{p.body}</p>
                  </motion.li>
                ))}
              </ul>
            </div>
          </GlassCard>
        </motion.div>
      </div>
    </section>
  );
}
