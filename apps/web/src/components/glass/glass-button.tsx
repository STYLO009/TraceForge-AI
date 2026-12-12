"use client";

import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * GlassButton — interactive liquid glass control.
 *
 * Fluidity comes from three stacked cues, all GPU-cheap:
 *   1. lift + press   — framer-motion transform (whileHover / whileTap)
 *   2. specular shift — the shared `.lg::before` radial follows the cursor
 *   3. sheen          — a travelling highlight band that only runs on hover
 */
const buttonVariants = cva(
  "group relative inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-[background,border-color,box-shadow,color] duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "text-white shadow-[0_10px_30px_-14px_var(--glow-violet)] hover:shadow-[0_16px_38px_-14px_var(--glow-violet)] " +
          "bg-[linear-gradient(135deg,#8B5CF6_0%,#6D28D9_46%,#0E7490_100%)] bg-[length:140%_140%] hover:bg-[linear-gradient(135deg,#9D7BFA_0%,#7C3AED_46%,#0891B2_100%)]",
        secondary:
          "lg-soft text-fg hover:border-[color-mix(in_srgb,var(--glass-rim)_55%,transparent)] hover:bg-[color-mix(in_srgb,var(--specular)_10%,var(--glass-2))]",
        ghost: "text-fg-muted hover:text-fg hover:bg-[color-mix(in_srgb,var(--specular)_10%,transparent)]",
        outline:
          "border border-border-strong text-fg hover:bg-[color-mix(in_srgb,var(--specular)_12%,transparent)] hover:border-[color-mix(in_srgb,var(--accent)_45%,transparent)]",
        accent:
          "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-accent ring-1 ring-inset ring-[color-mix(in_srgb,var(--accent)_35%,transparent)] hover:bg-[color-mix(in_srgb,var(--accent)_26%,transparent)]",
        danger:
          "bg-[color-mix(in_srgb,var(--danger)_16%,transparent)] text-danger ring-1 ring-inset ring-[color-mix(in_srgb,var(--danger)_35%,transparent)] hover:bg-[color-mix(in_srgb,var(--danger)_26%,transparent)]",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-lg px-3 text-xs",
        lg: "h-12 rounded-2xl px-6 text-base",
        icon: "size-10",
        "icon-sm": "size-8 rounded-lg",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface GlassButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  /** Travelling specular band on hover (default variant only). */
  sheen?: boolean;
}

/** Native handlers whose names collide with framer-motion's own props. */
const MOTION_CONFLICTS = [
  "onDrag",
  "onDragStart",
  "onDragEnd",
  "onDragEnter",
  "onDragExit",
  "onDragLeave",
  "onDragOver",
  "onDrop",
  "onAnimationStart",
  "onAnimationEnd",
  "onAnimationIteration",
] as const;

export const GlassButton = React.forwardRef<HTMLButtonElement, GlassButtonProps>(
  function GlassButton(
    { className, variant = "default", size, sheen, children, ...rest },
    ref,
  ) {
    const reduce = useReducedMotion();
    const withSheen = sheen ?? variant === "default";

    // strip native drag/animation handlers so they cannot clash with motion's
    const native: Record<string, unknown> = { ...rest };
    for (const key of MOTION_CONFLICTS) delete native[key];

    return (
      <motion.button
        ref={ref}
        className={cn(buttonVariants({ variant, size }), "overflow-hidden", className)}
        initial={false}
        whileHover={reduce ? undefined : { y: -1.5, scale: 1.015 }}
        whileTap={reduce ? undefined : { scale: 0.965, y: 0 }}
        transition={{ type: "spring", stiffness: 480, damping: 26, mass: 0.6 }}
        {...(native as React.ComponentProps<typeof motion.button>)}
      >
        {withSheen && <span className="lg-sheen btn-sheen" aria-hidden />}
        <span className="relative z-[1] inline-flex items-center gap-2">{children}</span>
      </motion.button>
    );
  },
);

GlassButton.displayName = "GlassButton";

/** Legacy alias — every existing `Button` call site now renders liquid glass. */
export const Button = GlassButton;
export { buttonVariants };
