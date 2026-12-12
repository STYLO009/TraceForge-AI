"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";

/**
 * Dependency-free SVG sparkline with gradient area fill.
 * Points: [timestampMs, value][]
 */
export function Sparkline({
  points,
  width = 220,
  height = 52,
  className,
  stroke,
  fill = true,
  showDot = true,
}: {
  points: Array<[number, number]>;
  width?: number;
  height?: number;
  className?: string;
  stroke?: string;
  fill?: boolean;
  showDot?: boolean;
}) {
  const { path, area, last, min, max } = useMemo(() => {
    if (points.length < 2) {
      return { path: "", area: "", last: null as null | [number, number], min: 0, max: 0 };
    }
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const pad = 4;
    const spanX = maxX - minX || 1;
    const spanY = maxY - minY || 1;

    const xy = points.map(
      ([x, y]) =>
        [
          pad + ((x - minX) / spanX) * (width - pad * 2),
          height - pad - ((y - minY) / spanY) * (height - pad * 2),
        ] as [number, number],
    );

    const d = xy.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const areaD = `${d} L${xy[xy.length - 1]![0].toFixed(1)},${height} L${xy[0]![0].toFixed(1)},${height} Z`;

    return {
      path: d,
      area: areaD,
      last: xy[xy.length - 1] ?? null,
      min: minY,
      max: maxY,
    };
  }, [points, width, height]);

  if (!path) {
    return (
      <div
        className={cn("flex items-center justify-center text-[11px] text-fg-subtle", className)}
        style={{ width, height }}
      >
        no data
      </div>
    );
  }

  const strokeColor = stroke ?? "var(--primary)";

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn("overflow-visible", className)}
      role="img"
      aria-label={`Trend from ${min.toFixed(1)} to ${max.toFixed(1)}`}
    >
      <defs>
        <linearGradient id={`spark-fill-${strokeColor.replace(/[^a-z]/gi, "")}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.32" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      {fill && (
        <path
          d={area}
          fill={`url(#spark-fill-${strokeColor.replace(/[^a-z]/gi, "")})`}
        />
      )}
      <path
        d={path}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {showDot && last && (
        <circle cx={last[0]} cy={last[1]} r="3" fill={strokeColor}>
          <animate attributeName="r" values="3;4.5;3" dur="2.4s" repeatCount="indefinite" />
        </circle>
      )}
    </svg>
  );
}
