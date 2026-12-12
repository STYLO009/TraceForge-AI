"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  BookOpen,
  BrainCircuit,
  FileText,
  FlaskConical,
  LayoutDashboard,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sparkles,
  Workflow,
  Box,
} from "lucide-react";
import { Wordmark } from "@/components/brand/logo";
import { cn } from "@/lib/utils";

export const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/incidents", label: "Incidents", icon: AlertTriangle },
  { href: "/twin", label: "Digital twin", icon: Network },
  { href: "/investigate", label: "Investigate", icon: Workflow },
  { href: "/explainability", label: "Explainability", icon: BrainCircuit },
  { href: "/what-if", label: "What-If lab", icon: FlaskConical },
  { href: "/knowledge", label: "Knowledge", icon: BookOpen },
  { href: "/reports", label: "Reports", icon: FileText },
  { href: "/models", label: "Models", icon: Box },
  { href: "/copilot", label: "Copilot", icon: Sparkles },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

/**
 * Floating liquid-glass workspace navigation.
 *
 * - Always rendered as a detached, rounded panel (no full-bleed sidebar rail).
 * - Collapsible: expanded shows labels, collapsed collapses to an icon rail.
 * - The active indicator is a `layoutId` pill, so it morphs between items
 *   instead of snapping.
 */
export function Sidebar({
  workspaceName,
  onNavigate,
  collapsed = false,
  onToggle,
  layoutId = "nav-active",
}: {
  workspaceName: string;
  onNavigate?: () => void;
  collapsed?: boolean;
  onToggle?: () => void;
  layoutId?: string;
}) {
  const pathname = usePathname();
  const reduce = useReducedMotion();

  return (
    <aside
      className={cn(
        "lg lg-blur sticky top-4 my-4 flex h-[calc(100dvh-2rem)] shrink-0 flex-col rounded-[26px] transition-[width] duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)]",
        collapsed ? "w-[76px]" : "w-[238px]",
      )}
      aria-label="Workspace navigation"
    >
      <div className="relative z-[1] flex h-16 shrink-0 items-center justify-between gap-2 px-4">
        <Link
          href="/dashboard"
          aria-label="TraceForge AI"
          className={cn("min-w-0 overflow-hidden", collapsed && "opacity-0 pointer-events-none")}
        >
          <Wordmark />
        </Link>
        {onToggle && (
          <button
            onClick={onToggle}
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
            className="hidden shrink-0 rounded-lg p-1.5 text-fg-subtle transition-colors hover:bg-[color-mix(in_srgb,var(--specular)_12%,transparent)] hover:text-fg lg:block"
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
        )}
      </div>

      <div
        className={cn(
          "px-4 pb-2",
          collapsed && "px-2 text-center",
        )}
      >
        {collapsed ? (
          <p
            className="mx-auto size-8 rounded-lg bg-primary-soft text-center font-mono text-[11px] font-bold leading-8 text-primary"
            title={workspaceName}
          >
            {workspaceName.slice(0, 1).toUpperCase()}
          </p>
        ) : (
          <>
            <p className="truncate text-[10px] font-bold uppercase tracking-widest text-fg-subtle">
              Workspace
            </p>
            <p className="truncate text-sm font-semibold text-fg" title={workspaceName}>
              {workspaceName}
            </p>
          </>
        )}
      </div>

      <nav
        className="relative z-[1] flex-1 space-y-1 overflow-y-auto overflow-x-hidden px-2.5 pb-3 pt-1"
        aria-label="Primary"
      >
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              title={collapsed ? label : undefined}
              className={cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-200",
                collapsed && "justify-center px-0",
                active ? "text-fg" : "text-fg-muted hover:text-fg",
              )}
            >
              {active && (
                <motion.span
                  layoutId={reduce ? undefined : layoutId}
                  transition={{ type: "spring", stiffness: 420, damping: 36 }}
                  className={cn(
                    "absolute inset-0 -z-10 rounded-xl",
                    "bg-[linear-gradient(120deg,color-mix(in_srgb,var(--primary)_24%,transparent),color-mix(in_srgb,var(--accent)_16%,transparent))]",
                    "shadow-[inset_0_1px_0_color-mix(in_srgb,var(--glass-top)_60%,transparent),0_0_0_1px_color-mix(in_srgb,var(--primary)_32%,transparent)]",
                  )}
                  aria-hidden
                />
              )}
              <Icon
                className={cn(
                  "size-4 shrink-0 transition-transform duration-300 group-hover:scale-110",
                  active && "text-accent",
                )}
              />
              <span className={cn("truncate", collapsed && "sr-only")}>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="relative z-[1] border-t border-border p-3">
        <div
          className={cn(
            "lg-soft rounded-xl p-2.5 text-[11px] text-fg-muted",
            collapsed && "px-1.5 text-center",
          )}
        >
          <p className="flex items-center gap-1.5 font-semibold text-warning">
            <span className="size-1.5 shrink-0 rounded-full bg-warning animate-pulse-soft" aria-hidden />
            <span className={cn(collapsed && "sr-only")}>SIMULATED DATA</span>
          </p>
          {!collapsed && (
            <p className="mt-1 leading-snug">
              Telemetry is generated by the built-in OpenTelemetry-style simulator.
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
