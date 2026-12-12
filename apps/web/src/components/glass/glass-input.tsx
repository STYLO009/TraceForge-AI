"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { useSpecular } from "@/components/glass/liquid-glass";

/**
 * GlassInput — frosted field with an inset bevel and a cyan focus halo.
 * The bevel (top light / bottom shadow) sells the optical depth; the halo is
 * the only glow, so fields stay readable in both themes.
 */
export const GlassInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function GlassInput({ className, type, onPointerMove, onPointerLeave, ...props }, ref) {
    const spec = useSpecular<HTMLInputElement>();
    const setRefs = React.useCallback(
      (node: HTMLInputElement | null) => {
        spec.ref.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [spec.ref, ref],
    );

    return (
      <input
        ref={setRefs}
        type={type}
        onPointerMove={(e) => {
          onPointerMove?.(e);
          spec.onPointerMove(e);
        }}
        onPointerLeave={(e) => {
          onPointerLeave?.(e);
          spec.onPointerLeave();
        }}
        className={cn(
          "flex h-11 w-full rounded-xl border border-border bg-[color-mix(in_srgb,var(--glass-2)_92%,transparent)] px-3.5 py-2 text-sm text-fg",
          "shadow-[inset_0_1px_2px_hsl(var(--shadow-depth)/0.2),inset_0_-1px_0_color-mix(in_srgb,var(--glass-top)_35%,transparent)]",
          "placeholder:text-fg-subtle transition-[border-color,box-shadow,background] duration-300",
          "hover:border-[color-mix(in_srgb,var(--accent)_35%,transparent)]",
          "focus-visible:border-accent focus-visible:outline-none focus-visible:shadow-[inset_0_1px_2px_hsl(var(--shadow-depth)/0.14),0_0_0_3px_color-mix(in_srgb,var(--accent)_24%,transparent)]",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...props}
      />
    );
  },
);
GlassInput.displayName = "GlassInput";

export const GlassTextarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function GlassTextarea({ className, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(
        "flex min-h-24 w-full rounded-xl border border-border bg-[color-mix(in_srgb,var(--glass-2)_92%,transparent)] px-3.5 py-2.5 text-sm text-fg",
        "shadow-[inset_0_1px_2px_hsl(var(--shadow-depth)/0.2)]",
        "placeholder:text-fg-subtle transition-[border-color,box-shadow] duration-300",
        "focus-visible:border-accent focus-visible:outline-none focus-visible:shadow-[inset_0_1px_2px_hsl(var(--shadow-depth)/0.14),0_0_0_3px_color-mix(in_srgb,var(--accent)_24%,transparent)]",
        className,
      )}
      {...props}
    />
  );
});
GlassTextarea.displayName = "GlassTextarea";

export function GlassLabel({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn(
        "text-[13px] font-semibold tracking-tight text-fg-muted transition-colors focus-within:text-accent",
        className,
      )}
      {...props}
    />
  );
}
