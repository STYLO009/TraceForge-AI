import { cn } from "@/lib/utils";

/**
 * TraceForge mark: a hexagonal forge cell with an inner pulse.
 * Pure SVG — scales from 20px (nav) to 64px (hero).
 */
export function LogoMark({ className, size = 28 }: { className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden
      className={cn("shrink-0", className)}
    >
      <defs>
        <linearGradient id="tf-grad" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8B5CF6" />
          <stop offset="1" stopColor="#22D3EE" />
        </linearGradient>
      </defs>
      <path
        d="M24 3.5 42.5 14v20L24 44.5 5.5 34V14L24 3.5Z"
        stroke="url(#tf-grad)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M24 13.5 34 19.5v11L24 36.5 14 30.5v-11L24 13.5Z"
        fill="url(#tf-grad)"
        fillOpacity="0.22"
        stroke="url(#tf-grad)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="24.5" r="3.6" fill="url(#tf-grad)" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="font-display text-[15px] font-bold tracking-tight text-fg">
        TRACE<span className="text-gradient">FORGE</span>
        <span className="ml-1.5 rounded-md bg-primary-soft px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-widest text-primary">
          AI
        </span>
      </span>
    </span>
  );
}
