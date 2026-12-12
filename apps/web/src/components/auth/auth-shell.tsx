"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Fingerprint, GitBranch, ShieldCheck } from "lucide-react";
import { Wordmark } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { NeuralOrb } from "@/components/auth/neural-orb";

const PILLARS = [
  { icon: GitBranch, label: "Agentic root-cause investigation" },
  { icon: ShieldCheck, label: "Human approval before recovery" },
  { icon: Fingerprint, label: "SHAP-explained predictions" },
];

/**
 * Split-screen auth stage.
 *
 * A fixed aurora + blueprint grid sits behind everything; the brand panel and
 * the form card both refract it. The right-hand card carries the travelling
 * sheen, an edge-refraction rim and a cursor-tracked specular so it reads as
 * a physical pane of glass rather than a translucent rectangle.
 */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  const rise = (delay: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 18 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] as const },
        };

  return (
    <div className="relative grid min-h-dvh lg:grid-cols-[1.08fr_1fr]">
      {/* ---------- fixed animated glass backdrop ---------- */}
      <div className="glass-v3-bg" aria-hidden>
        <div className="bg-grid absolute inset-0" />
        <span className="glass-v3-blob b-violet -left-40 -top-40 size-[560px]" />
        <span className="glass-v3-blob b-indigo -top-32 right-1/4 size-[420px]" />
        <span className="glass-v3-blob b-fuchsia left-1/3 top-1/3 size-[380px]" />
        <span className="glass-v3-blob b-cyan -bottom-48 -right-32 size-[520px]" />
      </div>

      {/* ---------- left: brand + 3D neural core ---------- */}
      <section className="glass-side relative z-10 hidden overflow-hidden border-r border-white/40 lg:flex lg:flex-col dark:border-white/10">
        <span
          aria-hidden
          className="pointer-events-none absolute -left-32 top-1/3 size-[480px] rounded-full opacity-30 blur-[110px]"
          style={{ background: "radial-gradient(closest-side, var(--aurora-a), transparent)" }}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -right-24 bottom-0 size-[380px] rounded-full opacity-25 blur-[100px]"
          style={{ background: "radial-gradient(closest-side, var(--aurora-b), transparent)" }}
        />

        <div className="relative z-[1] flex items-center justify-between p-7">
          <Link href="/" aria-label="TraceForge AI home">
            <Wordmark />
          </Link>
          <ThemeToggle />
        </div>

        <div className="relative z-[1] flex flex-1 flex-col items-center justify-center px-10 pb-6">
          {/* orbit rings behind the sphere */}
          <div className="relative size-[400px] max-w-full">
            <span
              aria-hidden
              className="absolute inset-0 rounded-full border border-dashed border-[color-mix(in_srgb,var(--accent)_28%,transparent)] animate-ring-spin"
            />
            <span
              aria-hidden
              className="absolute inset-8 rounded-full border border-[color-mix(in_srgb,var(--primary)_30%,transparent)] [animation:ring-spin_34s_linear_infinite_reverse]"
            />
            <span
              aria-hidden
              className="absolute inset-0 rounded-full opacity-60 blur-2xl animate-pulse-soft"
              style={{
                background:
                  "radial-gradient(closest-side, color-mix(in srgb, var(--primary) 55%, transparent), transparent 70%)",
              }}
            />
            <div className="absolute inset-0 animate-float">
              <NeuralOrb className="size-full" />
            </div>
          </div>

          <motion.p
            {...rise(0.15)}
            className="mt-8 max-w-sm text-center font-display text-xl font-semibold leading-snug text-fg"
          >
            Your incident graph, <span className="text-gradient">thinking in real time.</span>
          </motion.p>
          <motion.p
            {...rise(0.22)}
            className="mt-2 max-w-sm text-center text-sm text-fg-muted"
          >
            1,200 nodes · cursor-reactive · click the sphere to pulse it
          </motion.p>

          <motion.ul {...rise(0.3)} className="mt-7 flex flex-col gap-2.5">
            {PILLARS.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="glass-pill flex items-center gap-2.5 rounded-full border border-white/40 px-4 py-2 text-xs font-medium text-fg dark:border-white/10"
              >
                <Icon className="size-3.5 shrink-0 text-accent" aria-hidden />
                {label}
              </li>
            ))}
          </motion.ul>
        </div>

        <div className="relative z-[1] flex items-center justify-between px-7 py-5 text-[11px] text-fg-subtle">
          <span className="font-mono">SVC-TOPOLOGY v0.9</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-success animate-pulse-soft" aria-hidden />
            neural core online
          </span>
        </div>
      </section>

      {/* ---------- right: glass form card ---------- */}
      <section className="relative z-10 flex flex-col">
        <div className="flex items-center justify-between p-5 lg:hidden">
          <Link href="/" aria-label="TraceForge AI home">
            <Wordmark />
          </Link>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
          </div>
        </div>

        <main
          id="main"
          className="flex flex-1 items-center justify-center px-5 pb-10 pt-4 sm:px-10"
        >
          <motion.div
            {...(reduce
              ? {}
              : {
                  initial: { opacity: 0, y: 26, rotateX: 7 },
                  animate: { opacity: 1, y: 0, rotateX: 0 },
                  transition: { duration: 0.75, ease: [0.22, 1, 0.36, 1] as const },
                })}
            style={{ transformPerspective: 1200 }}
            className="glass-v3 relative w-full max-w-[452px] p-7 sm:p-9"
          >
            <span className="lg-sheen" aria-hidden />
            <div className="relative z-[1]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] px-2.5 py-1 font-mono text-[10px] font-bold tracking-widest text-accent">
                <span className="size-1.5 rounded-full bg-accent animate-pulse-soft" aria-hidden />
                SECURE WORKSPACE
              </span>

              <h1 className="font-display mt-4 text-2xl font-bold tracking-tight text-fg">
                {title}
              </h1>
              <p className="mt-1.5 text-sm text-fg-muted">{subtitle}</p>

              <div className="mt-7">{children}</div>

              {footer && (
                <div className="mt-6 border-t border-white/60 pt-5 text-center text-sm text-fg-muted dark:border-white/10">
                  {footer}
                </div>
              )}
            </div>
          </motion.div>
        </main>

        <footer className="px-5 pb-6 text-center text-[11px] text-fg-subtle">
          © {new Date().getFullYear()} TraceForge AI ·{" "}
          <Link href="/privacy" className="transition-colors hover:text-fg">
            Privacy
          </Link>{" "}
          ·{" "}
          <Link href="/terms" className="transition-colors hover:text-fg">
            Terms
          </Link>
        </footer>
      </section>
    </div>
  );
}
