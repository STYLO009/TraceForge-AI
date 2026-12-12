import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge Tailwind classes with conflict resolution. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Format a number compactly (1.2k, 3.4M). */
export function formatCompact(n: number): string {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

/** Format ms with unit, adaptive precision. */
export function formatMs(ms: number): string {
  if (ms < 1) return `${ms.toFixed(2)}ms`;
  if (ms < 1000) return `${ms.toFixed(0)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

/** Relative time like "3m ago", "2h ago". */
export function timeAgo(date: Date | string | number): string {
  const d = new Date(date).getTime();
  const diff = Date.now() - d;
  const sec = Math.round(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.round(hr / 24)}d ago`;
}

/** Severity/status token colors — shared by chips, dots and charts. */
export const SEVERITY_STYLES: Record<string, string> = {
  "SEV-1": "bg-red-500/15 text-red-400 ring-red-500/30",
  "SEV-2": "bg-amber-500/15 text-amber-400 ring-amber-500/30",
  "SEV-3": "bg-sky-500/15 text-sky-400 ring-sky-500/30",
  "SEV-4": "bg-zinc-500/15 text-zinc-400 ring-zinc-500/30",
  CRITICAL: "bg-red-500/15 text-red-400 ring-red-500/30",
  HIGH: "bg-amber-500/15 text-amber-400 ring-amber-500/30",
  MEDIUM: "bg-sky-500/15 text-sky-400 ring-sky-500/30",
  LOW: "bg-zinc-500/15 text-zinc-400 ring-zinc-500/30",
};

export const STATUS_STYLES: Record<string, string> = {
  OPEN: "bg-red-500/15 text-red-400 ring-red-500/30",
  INVESTIGATING: "bg-violet-500/15 text-violet-400 ring-violet-500/30",
  AWAITING_APPROVAL: "bg-amber-500/15 text-amber-400 ring-amber-500/30",
  MONITORING: "bg-sky-500/15 text-sky-400 ring-sky-500/30",
  RESOLVED: "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30",
  CLOSED: "bg-zinc-500/15 text-zinc-400 ring-zinc-500/30",
  healthy: "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30",
  degraded: "bg-amber-500/15 text-amber-400 ring-amber-500/30",
  critical: "bg-red-500/15 text-red-400 ring-red-500/30",
  // agent-run lifecycle
  QUEUED: "bg-zinc-500/15 text-zinc-400 ring-zinc-500/30",
  RUNNING: "bg-violet-500/15 text-violet-400 ring-violet-500/30",
  COMPLETED: "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30",
  APPROVED: "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30",
  REJECTED: "bg-red-500/15 text-red-400 ring-red-500/30",
  FAILED: "bg-red-500/15 text-red-400 ring-red-500/30",
  PENDING: "bg-amber-500/15 text-amber-400 ring-amber-500/30",
};

/** Is this telemetry/data simulated? Rendered as a persistent provenance badge. */
export const SIMULATED_LABEL = "SIMULATED";
