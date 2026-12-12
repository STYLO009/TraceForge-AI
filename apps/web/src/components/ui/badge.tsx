import * as React from "react";
import { cn, SEVERITY_STYLES, STATUS_STYLES } from "@/lib/utils";

type BadgeProps = React.HTMLAttributes<HTMLSpanElement> & {
  variant?: "default" | "primary" | "accent" | "outline" | "severity" | "status";
  /** For variant="severity" | "status": the raw value, e.g. "SEV-1" or "OPEN". */
  value?: string;
};

const BASE =
  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset transition-colors";

const VARIANT: Record<string, string> = {
  default: "bg-surface-3 text-fg-muted ring-border",
  primary: "bg-primary-soft text-primary ring-primary/30",
  accent: "bg-accent-soft text-accent ring-accent/30",
  outline: "bg-transparent text-fg-muted ring-border-strong",
};

export function Badge({ className, variant = "default", value, children, ...props }: BadgeProps) {
  let cls: string;
  let label = children;
  if (variant === "severity") {
    cls = SEVERITY_STYLES[value ?? ""] ?? VARIANT.default;
    label = children ?? (value ? value.toUpperCase() : undefined);
  } else if (variant === "status") {
    cls = STATUS_STYLES[value ?? ""] ?? VARIANT.default;
    label = children ?? value?.replace(/_/g, " ");
  } else {
    cls = VARIANT[variant] ?? VARIANT.default;
    label = children ?? value;
  }
  return (
    <span className={cn(BASE, cls, className)} {...props}>
      {label}
    </span>
  );
}
