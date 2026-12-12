"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { LiquidGlass } from "@/components/glass/liquid-glass";

/**
 * GlassNavbar — a floating, refracting navigation surface.
 * `variant="pill"` insets it from the viewport edges (marketing + app chrome);
 * `variant="bar"` spans edge-to-edge for compact layouts.
 */
export function GlassNavbar({
  className,
  variant = "pill",
  children,
  ...props
}: React.HTMLAttributes<HTMLElement> & { variant?: "pill" | "bar" }) {
  return (
    <LiquidGlass
      as="header"
      blur
      radius="xl"
      interactive={false}
      className={cn(
        "flex items-center gap-3",
        variant === "pill"
          ? "mx-auto mt-3 h-14 max-w-6xl px-4 sm:px-5"
          : "h-16 w-full rounded-none border-x-0 border-t-0 px-4 sm:px-6",
        className,
      )}
      {...props}
    >
      {children}
    </LiquidGlass>
  );
}
