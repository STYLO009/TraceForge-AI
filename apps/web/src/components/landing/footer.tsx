import Link from "next/link";
import { GlassFooter } from "@/components/glass/glass-footer";

const COLUMNS: Array<{
  title: string;
  links: Array<{ label: string; href: string; external?: boolean }>;
}> = [
  {
    title: "Platform",
    links: [
      { label: "Dashboard", href: "/dashboard" },
      { label: "Digital twin", href: "/twin" },
      { label: "Explainability", href: "/explainability" },
      { label: "What-If lab", href: "/what-if" },
      { label: "Copilot", href: "/copilot" },
    ],
  },
  {
    title: "Resources",
    links: [
      {
        label: "Documentation",
        href: "https://github.com/traceforge-ai/traceforge",
        external: true,
      },
      { label: "API reference", href: "/docs/api" },
      { label: "Architecture", href: "/docs/architecture" },
      { label: "Status", href: "/status" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "GitHub", href: "https://github.com/traceforge-ai/traceforge", external: true },
      { label: "Contact", href: "mailto:hello@traceforge.dev" },
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
    ],
  },
];

/**
 * Marketing footer — the full link matrix inside one refracting glass panel
 * (GlassFooter provides the brand row + tagline; the columns are its child).
 */
export function LandingFooter() {
  return (
    <GlassFooter className="pt-10">
      <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr_1fr_1fr]">
        <div>
          <p className="max-w-xs text-sm leading-relaxed text-fg-muted">
            Autonomous incident intelligence with explainable ML, agentic investigation and
            human-approved recovery.
          </p>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--success)_35%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] px-3 py-1 text-[11px] font-semibold text-success">
            <span className="size-1.5 rounded-full bg-success animate-pulse-soft" aria-hidden />
            All systems operational
          </p>
        </div>

        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h3 className="font-display text-xs font-bold uppercase tracking-widest text-fg-subtle">
              {col.title}
            </h3>
            <ul className="mt-3 space-y-2">
              {col.links.map((l) => (
                <li key={l.label}>
                  <Link
                    href={l.href}
                    {...(l.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className="text-sm text-fg-muted transition-colors hover:text-fg"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="mt-9 flex flex-col items-start justify-between gap-3 border-t border-border pt-5 text-xs text-fg-subtle sm:flex-row sm:items-center">
        <p>© {new Date().getFullYear()} TraceForge AI. All rights reserved.</p>
        <p className="font-mono">
          Detect. Investigate. <span className="text-gradient">Explain.</span> Resolve.
        </p>
      </div>
    </GlassFooter>
  );
}
