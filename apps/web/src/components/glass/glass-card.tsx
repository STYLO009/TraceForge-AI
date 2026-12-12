import * as React from "react";
import { cn } from "@/lib/utils";
import { LiquidGlass, type LiquidGlassProps } from "@/components/glass/liquid-glass";

/**
 * GlassCard — the standard content container.
 * Optical depth comes from LiquidGlass (volume gradient + bevel + rim +
 * specular); content sits above the highlights via `relative z-[1]`.
 */
export interface GlassCardProps extends LiquidGlassProps {
  /** Adds a gentle entrance animation. */
  animate?: boolean;
}

export const GlassCard = React.forwardRef<HTMLDivElement, GlassCardProps>(function GlassCard(
  { className, animate = true, radius = "lg", ...rest },
  ref,
) {
  return (
    <LiquidGlass
      ref={ref}
      radius={radius}
      className={cn(animate && "animate-fade-up", "text-fg", className)}
      {...rest}
    />
  );
});

export function GlassCardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("relative z-[1] flex flex-col gap-1.5 p-5", className)} {...props} />;
}

export function GlassCardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn("font-display text-sm font-semibold tracking-tight text-fg", className)}
      {...props}
    />
  );
}

export function GlassCardDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-sm text-fg-muted", className)} {...props} />;
}

export function GlassCardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("relative z-[1] p-5 pt-0", className)} {...props} />;
}

export function GlassCardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("relative z-[1] flex items-center gap-2 border-t border-border p-5 pt-4", className)}
      {...props}
    />
  );
}
