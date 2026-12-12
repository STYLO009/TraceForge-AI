"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Badge } from "@/components/ui/badge";

const STAGES = [
  { id: "01", name: "Supervisor", desc: "Plans the run, fans out to specialists, keeps state." },
  { id: "02", name: "Detection", desc: "Scores telemetry windows; opens an incident on anomaly." },
  { id: "03", name: "Investigation", desc: "Correlates services, traces, logs and recent deploys." },
  { id: "04", name: "RAG Research", desc: "Retrieves runbooks & past postmortems with citations." },
  { id: "05", name: "Root Cause", desc: "Ranks candidate causes; picks the best-supported one." },
  { id: "06", name: "Explainability", desc: "Attaches SHAP contributions to the triggering prediction." },
  { id: "07", name: "Verification", desc: "Cross-checks the hypothesis against live evidence." },
  { id: "08", name: "Resolution", desc: "Drafts a remediation plan — never executes it blindly." },
  { id: "09", name: "Human Approval", desc: "Destructive actions pause here. Always. No exceptions." },
  { id: "10", name: "Report", desc: "Ships a cited incident report to your workspace." },
];

export function HowItWorks() {
  const reduce = useReducedMotion() ?? false;
  const [active, setActive] = useState(0);
  const [mounted, setMounted] = useState(false);

  /* auto-advance every 2.5s — paused entirely under reduced motion */
  useEffect(() => {
    if (reduce) return;
    const id = window.setInterval(() => {
      setActive((i) => (i + 1) % STAGES.length);
    }, 2500);
    return () => window.clearInterval(id);
  }, [reduce]);

  useEffect(() => setMounted(true), []);

  return (
    <section id="how-it-works" className="relative scroll-mt-24 py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="accent">Agent pipeline</Badge>
          <h2 className="font-display mt-4 text-3xl font-bold tracking-tight text-fg sm:text-4xl">
            Ten stages. One LangGraph run.
          </h2>
          <p className="mt-3 text-fg-muted">
            Every transition streams to your screen over SSE — watch the agents think, retry and
            verify in real time.
          </p>
        </div>

        <ol className="relative mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {/* connecting rail */}
          <span
            aria-hidden
            className="absolute left-0 right-0 top-[18px] hidden h-px bg-gradient-to-r from-primary/50 via-accent/50 to-transparent lg:block"
          />
          {STAGES.map((s, i) => {
            const isActive = i === active;
            return (
              <motion.li
                key={s.id}
                initial={reduce ? {} : { opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.45, delay: (i % 5) * 0.07 }}
                className="relative"
              >
                <button
                  type="button"
                  onClick={() => setActive(i)}
                  aria-current={isActive ? "step" : undefined}
                  className="bento group relative w-full p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {/* morphing active indicator — glides between stages */}
                  {isActive && (
                    <motion.span
                      aria-hidden
                      layoutId={reduce ? undefined : "stage-active"}
                      className="pointer-events-none absolute inset-0 rounded-[inherit] border border-accent/45 bg-accent-soft"
                      transition={
                        reduce ? undefined : { type: "spring", stiffness: 440, damping: 34 }
                      }
                    />
                  )}

                  <div className="relative z-[1]">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-gradient">
                        {s.id}
                      </span>
                      {isActive && (
                        <span
                          className="size-1.5 rounded-full bg-accent animate-pulse-soft"
                          aria-hidden
                        />
                      )}
                      {s.name === "Human Approval" && (
                        <span
                          className="ml-auto size-2 rounded-full bg-warning animate-pulse-soft"
                          aria-hidden
                        />
                      )}
                    </div>
                    <h3 className="font-display mt-1 text-sm font-semibold text-fg">{s.name}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-fg-muted">{s.desc}</p>
                  </div>
                </button>
              </motion.li>
            );
          })}
        </ol>

        {mounted && (
          <p className="mt-6 text-center text-xs text-fg-subtle" aria-live="polite">
            {reduce
              ? "Reduced motion is on — stages stay put until you select one."
              : "The run highlights a stage every 2.5 seconds — select any stage to jump to it."}
          </p>
        )}

        <p className="mt-3 text-center text-xs text-fg-subtle">
          Stage 09 is a hard gate: recovery actions remain <strong>queued</strong> until a human
          with <code className="font-mono text-warning">incident.approve</code> permission signs off.
        </p>
      </div>
    </section>
  );
}
