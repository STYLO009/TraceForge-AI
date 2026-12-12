"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";
import {
  healthColor,
  type Graph,
} from "@/components/app/topology/topology-graph";

/**
 * Dependency-free 2D topology — the honest fallback when WebGL is
 * unavailable or the user prefers reduced motion. Same graph, same selection
 * behaviour, same failure wave (CSS keyframes, disabled under reduced motion).
 */
export function TopologyFallback({
  graph,
  depths,
  epicentre,
  selected,
  hovered,
  onSelect,
  onHover,
  waveKey,
  animate = true,
  className,
}: {
  graph: Graph;
  depths: Float32Array;
  epicentre: number;
  selected: number;
  hovered: number;
  onSelect: (i: number) => void;
  onHover: (i: number) => void;
  waveKey: number;
  animate?: boolean;
  className?: string;
}) {
  // fit the graph into a viewBox with a uniform margin
  const { viewBox, points } = useMemo(() => {
    const n = graph.nodes.length;
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = graph.pos[i * 3]!;
      const y = graph.pos[i * 3 + 1]!;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (!Number.isFinite(minX)) {
      minX = -1;
      maxX = 1;
      minY = -1;
      maxY = 1;
    }
    const pad = 1.6;
    minX -= pad;
    maxX += pad;
    minY -= pad;
    maxY += pad;
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < n; i++) pts.push({ x: graph.pos[i * 3]!, y: graph.pos[i * 3 + 1]! });
    return { viewBox: `${minX} ${minY} ${maxX - minX} ${maxY - minY}`, points: pts };
  }, [graph]);

  const spanX = useMemo(() => {
    const parts = viewBox.split(" ");
    return Number(parts[2]) || 10;
  }, [viewBox]);
  const labelSize = Math.max(0.34, spanX * 0.026);
  const nodeR = Math.max(0.42, spanX * 0.038);

  return (
    <svg
      viewBox={viewBox}
      className={cn("h-full w-full", className)}
      role="img"
      aria-label="Service topology graph (2D)"
    >
      {/* edges */}
      <g>
        {graph.edges.map(([a, b]) => {
          const dmin = Math.min(depths[a]!, depths[b]!);
          const delay = Number.isFinite(dmin) ? dmin * 0.45 : 0;
          return (
            <line
              key={`${a}-${b}`}
              x1={points[a]!.x}
              y1={points[a]!.y}
              x2={points[b]!.x}
              y2={points[b]!.y}
              stroke="#22d3ee"
              strokeOpacity={0.28}
              strokeWidth={spanX * 0.012}
              className={animate && Number.isFinite(dmin) ? "twin-edge-wave" : undefined}
              style={animate ? { animationDelay: `${delay}s` } : undefined}
            />
          );
        })}
      </g>

      {/* nodes */}
      <g>
        {graph.nodes.map((node, i) => {
          const p = points[i]!;
          const isActive = selected === i;
          const isHover = hovered === i;
          const isEpicentre = epicentre === i;
          const d = depths[i]!;
          const delay = Number.isFinite(d) ? d * 0.45 : 0;
          const fill = healthColor(node.status);
          return (
            <g
              key={node.id}
              role="button"
              tabIndex={0}
              aria-label={`${node.name}, ${node.status}`}
              aria-pressed={isActive}
              className="cursor-pointer outline-none"
              onClick={() => onSelect(i)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(i);
                }
              }}
              onPointerEnter={() => onHover(i)}
              onPointerLeave={() => onHover(-1)}
            >
              {/* epicentre halo (violet, matches the legend) */}
              {isEpicentre && (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={nodeR * 2.15}
                  fill="none"
                  stroke="#8b5cf6"
                  strokeOpacity={0.7}
                  strokeWidth={spanX * 0.012}
                  strokeDasharray={`${spanX * 0.05} ${spanX * 0.025}`}
                />
              )}

              {/* selection / hover ring */}
              {(isActive || isHover) && (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={nodeR * 1.75}
                  fill="none"
                  stroke={isActive ? "#8b5cf6" : "#22d3ee"}
                  strokeOpacity={0.85}
                  strokeWidth={spanX * 0.014}
                />
              )}

              {/* failure wave pulse */}
              {animate && Number.isFinite(d) && (
                <circle
                  key={`wave-${waveKey}`}
                  cx={p.x}
                  cy={p.y}
                  r={nodeR}
                  fill={fill}
                  className="twin-node-wave"
                  style={{ animationDelay: `${delay}s` }}
                />
              )}

              <circle
                cx={p.x}
                cy={p.y}
                r={nodeR}
                fill={fill}
                fillOpacity={0.92}
                stroke="var(--bg)"
                strokeWidth={spanX * 0.008}
              />

              <text
                x={p.x}
                y={p.y + nodeR + labelSize * 1.4}
                textAnchor="middle"
                fontSize={labelSize}
                fontFamily="var(--font-mono, monospace)"
                fill="var(--fg-muted)"
                className="select-none"
              >
                {node.name}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
