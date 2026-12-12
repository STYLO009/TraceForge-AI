"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ specular
 * Dynamic lighting: the pointer position becomes --lg-x / --lg-y on the
 * element, and the `.lg::before` radial gradient follows it. Coordinates are
 * applied inside a single rAF tick so a fast cursor costs one style write per
 * frame instead of one per pointer event.
 */
export function useSpecular<T extends HTMLElement>() {
  const ref = React.useRef<T | null>(null);
  const frame = React.useRef<number | null>(null);
  const next = React.useRef<{ x: number; y: number } | null>(null);

  const flush = React.useCallback(() => {
    frame.current = null;
    const el = ref.current;
    const p = next.current;
    if (!el || !p) return;
    el.style.setProperty("--lg-x", `${p.x.toFixed(2)}%`);
    el.style.setProperty("--lg-y", `${p.y.toFixed(2)}%`);
  }, []);

  const onPointerMove = React.useCallback(
    (e: React.PointerEvent<T>) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      next.current = {
        x: ((e.clientX - r.left) / r.width) * 100,
        y: ((e.clientY - r.top) / r.height) * 100,
      };
      if (frame.current == null) frame.current = requestAnimationFrame(flush);
    },
    [flush],
  );

  const onPointerLeave = React.useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--lg-x", "50%");
    el.style.setProperty("--lg-y", "-10%");
  }, []);

  React.useEffect(
    () => () => {
      if (frame.current != null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  return { ref, onPointerMove, onPointerLeave };
}

/* ---------------------------------------------------------------- LiquidGlass
 * The primitive every other glass component is built from: a translucent
 * refractive panel with bevelled edges, a gradient rim and cursor-tracked
 * specular lighting.
 */
type Radius = "sm" | "md" | "lg" | "xl" | "full";

const RADII: Record<Radius, string> = {
  sm: "rounded-xl",
  md: "rounded-2xl",
  lg: "rounded-[22px]",
  xl: "rounded-[28px]",
  full: "rounded-full",
};

export interface LiquidGlassProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Adds backdrop-filter refraction. Use sparingly (navbars, modals, drawers). */
  blur?: boolean;
  /** Softer inner tile — no rim or depth shadow, for nested surfaces. */
  soft?: boolean;
  /** Coloured outer glow. */
  glow?: "cyan" | "violet" | "none";
  /** Travelling specular band. */
  sheen?: boolean;
  /** Track the pointer with the specular highlight. */
  interactive?: boolean;
  radius?: Radius;
  as?: keyof React.JSX.IntrinsicElements;
}

export const LiquidGlass = React.forwardRef<HTMLDivElement, LiquidGlassProps>(function LiquidGlass(
  {
    className,
    blur,
    soft,
    glow = "none",
    sheen,
    interactive = true,
    radius = "lg",
    as: Tag = "div",
    children,
    onPointerMove,
    onPointerLeave,
    ...rest
  },
  forwardedRef,
) {
  const spec = useSpecular<HTMLDivElement>();
  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      spec.ref.current = node;
      if (typeof forwardedRef === "function") forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    },
    [spec.ref, forwardedRef],
  );

  const Comp = Tag as React.ElementType;

  return (
    <Comp
      ref={setRefs}
      className={cn(
        !soft && "lg",
        soft && "lg-soft",
        blur && "lg-blur",
        glow === "cyan" && "lg-glow-cyan",
        glow === "violet" && "lg-glow-violet",
        RADII[radius],
        className,
      )}
      onPointerMove={
        interactive
          ? (e: React.PointerEvent<HTMLDivElement>) => {
              onPointerMove?.(e);
              spec.onPointerMove(e);
            }
          : onPointerMove
      }
      onPointerLeave={
        interactive
          ? (e: React.PointerEvent<HTMLDivElement>) => {
              onPointerLeave?.(e);
              spec.onPointerLeave();
            }
          : onPointerLeave
      }
      {...rest}
    >
      {sheen && <span className="lg-sheen" aria-hidden />}
      {children}
    </Comp>
  );
});
