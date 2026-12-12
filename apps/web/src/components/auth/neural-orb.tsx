"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";

/**
 * Loads the three.js scene client-side only (no SSR/CSR bundle cost on server).
 * Falls back to a lightweight 2D SVG orb when WebGL is unavailable or the
 * user prefers reduced motion (static frame, CSS-only shimmer).
 */

const NeuralOrbScene = dynamic(() => import("./neural-orb-scene"), {
  ssr: false,
  loading: () => <OrbFallback label />,
});

function hasWebGL(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") ?? canvas.getContext("webgl")),
    );
  } catch {
    return false;
  }
}

function OrbFallback({ label = false }: { label?: boolean }) {
  return (
    <div
      className="relative flex size-full items-center justify-center"
      role="img"
      aria-label="Neural sphere"
    >
      <span
        className="absolute size-[62%] rounded-full opacity-70 blur-2xl animate-pulse-soft"
        style={{ background: "radial-gradient(closest-side, rgba(139,92,246,0.6), transparent)" }}
        aria-hidden
      />
      <svg viewBox="0 0 200 200" className="relative size-[78%]" aria-hidden>
        <defs>
          <radialGradient id="orb-fill" cx="38%" cy="32%">
            <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.9" />
            <stop offset="55%" stopColor="#8B5CF6" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#111827" stopOpacity="0.9" />
          </radialGradient>
        </defs>
        <circle cx="100" cy="100" r="64" fill="url(#orb-fill)" />
        <g fill="none" stroke="#8B5CF6" strokeOpacity="0.5">
          <circle cx="100" cy="100" r="76" strokeDasharray="4 7" />
          <circle cx="100" cy="100" r="88" strokeDasharray="2 10" stroke="#22D3EE" strokeOpacity="0.35" />
        </g>
        {Array.from({ length: 26 }).map((_, i) => {
          const a = (i / 26) * Math.PI * 2;
          const r = 64 + ((i * 37) % 22);
          // Round: server/client runtimes can differ in the last float digit of
          // Math.cos/sin, which React reports as a hydration mismatch.
          const cx = +(100 + Math.cos(a) * r).toFixed(2);
          const cy = +(100 + Math.sin(a) * r).toFixed(2);
          return (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={i % 3 === 0 ? 2.6 : 1.6}
              fill={i % 2 ? "#22D3EE" : "#8B5CF6"}
            />
          );
        })}
      </svg>
      {label && (
        <span className="absolute bottom-3 font-mono text-[10px] tracking-widest text-fg-subtle">
          NEURAL CORE
        </span>
      )}
    </div>
  );
}

export function NeuralOrb({ className }: { className?: string }) {
  const reducedMotion = useReducedMotion();
  const [webgl, setWebgl] = useState<boolean | null>(null);

  useEffect(() => setWebgl(hasWebGL()), []);

  const showScene = webgl === true && !reducedMotion;

  return (
    <div className={className ?? "size-full"} aria-hidden={!showScene}>
      {showScene ? (
        <NeuralOrbScene reduced={Boolean(reducedMotion)} />
      ) : (
        <OrbFallback label />
      )}
    </div>
  );
}
