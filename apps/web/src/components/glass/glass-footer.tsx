import Link from "next/link";
import { cn } from "@/lib/utils";
import { Wordmark } from "@/components/brand/logo";

const LINKS = [
  { label: "Docs", href: "/docs/api" },
  { label: "GitHub", href: "https://github.com/traceforge-ai/traceforge", external: true },
  { label: "Status", href: "/status" },
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
];

/**
 * GlassFooter — the minimal refracting footer used under the app shell and
 * the marketing site. Deliberately thin so it never competes with content.
 */
export function GlassFooter({
  className,
  compact = false,
  children,
}: {
  className?: string;
  /** Hide the link row (app shell variant). */
  compact?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <footer className={cn("px-4 pb-5 pt-6 sm:px-6", className)}>
      <div className="lg lg-soft mx-auto flex max-w-7xl flex-col gap-4 rounded-2xl px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Wordmark className="scale-90 origin-left" />
            <span className="hidden h-4 w-px bg-border sm:block" aria-hidden />
            <p className="hidden text-[11px] text-fg-subtle sm:block">
              Detect. Investigate. <span className="text-gradient">Explain.</span> Resolve.
            </p>
          </div>

          {!children && (
            <nav className="flex flex-wrap items-center gap-x-4 gap-y-2" aria-label="Footer">
              {LINKS.map((l) => (
                <Link
                  key={l.label}
                  href={l.href}
                  {...(l.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="text-[11px] font-medium text-fg-subtle transition-colors hover:text-fg"
                >
                  {l.label}
                </Link>
              ))}
              {!compact && (
                <span className="font-mono text-[10px] text-fg-subtle">v0.1.0</span>
              )}
            </nav>
          )}
        </div>

        {children && <div className="border-t border-border pt-5">{children}</div>}
      </div>
    </footer>
  );
}
