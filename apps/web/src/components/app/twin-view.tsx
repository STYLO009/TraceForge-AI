"use client";

import Link from "next/link";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  RotateCcw,
  Share2,
  Zap,
} from "lucide-react";
import { GlassButton, GlassCard, GlassCardHeader, GlassCardTitle, buttonVariants } from "@/components/glass";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { usePoll } from "@/components/app/use-poll";
import {
  buildGraph,
  bfsDepths,
  findEpicentre,
  healthColor,
  isOpenIncident,
  SEVERITY_RANK,
  type Graph,
  type IncidentLite,
  type ServiceNode,
} from "@/components/app/topology/topology-graph";
import { TopologyFallback } from "@/components/app/topology/topology-fallback";

/**
 * Digital twin — interactive 3D service topology with failure propagation.
 *
 * The heavy Three.js scene is loaded client-side only (WebGL check → lazy
 * import), so SSR never needs a GL context and the page paints instantly.
 * Under reduced motion the scene renders one static frame (autoRotate off,
 * wave looped once) and the 2D SVG fallback stays available for devices
 * without WebGL.
 */

const TopologyScene = lazy(() => import("@/components/app/topology/topology-scene"));

type ServicesResponse = {
  services: ServiceNode[];
  openIncidents: Array<{
    id: string;
    severity: string;
    serviceId: string | null;
    title: string;
    status: string;
  }>;
};
type IncidentsResponse = { incidents: IncidentLite[] };

/* ------------------------------------------------------------- WebGL probe */

function probeWebGL(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2") ??
      canvas.getContext("webgl") ??
      canvas.getContext("experimental-webgl");
    return Boolean(gl);
  } catch {
    return false;
  }
}

/* --------------------------------------------------------------- page */

export function TwinView() {
  const reduceMotion = useReducedMotion();

  const services = usePoll<ServicesResponse>("/api/services", 30_000);
  const incidents = usePoll<IncidentsResponse>("/api/incidents?limit=50", 30_000);

  const graph: Graph = useMemo(
    () => buildGraph(services.data?.services ?? []),
    [services.data],
  );

  const [selected, setSelected] = useState(-1);
  const [hovered, setHovered] = useState(-1);
  const [waveKey, setWaveKey] = useState(0);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const canvasHost = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setWebgl(probeWebGL());
  }, []);

  const incidentList = useMemo(() => incidents.data?.incidents ?? [], [incidents.data]);

  const epicentre = useMemo(() => findEpicentre(graph, incidentList), [graph, incidentList]);
  const depths = useMemo(
    () => (epicentre >= 0 ? bfsDepths(graph, epicentre) : new Float32Array(graph.nodes.length).fill(Infinity)),
    [graph, epicentre],
  );

  // keep the selection valid when the graph reloads
  useEffect(() => {
    if (selected >= graph.nodes.length) setSelected(-1);
  }, [graph, selected]);

  const replayWave = useCallback(() => setWaveKey((k) => k + 1), []);

  const stats = useMemo(() => {
    const total = graph.nodes.length;
    const critical = graph.nodes.filter((n) => n.status === "critical").length;
    const degraded = graph.nodes.filter((n) => n.status === "degraded").length;
    const open = incidentList.filter(isOpenIncident).length;
    return { total, critical, degraded, open };
  }, [graph, incidentList]);

  const blastRadius = useMemo(() => {
    if (epicentre < 0) return [] as Array<{ name: string; depth: number; status: string }>;
    const out: Array<{ name: string; depth: number; status: string }> = [];
    graph.nodes.forEach((n, i) => {
      const d = depths[i]!;
      if (Number.isFinite(d) && d > 0) out.push({ name: n.name, depth: d, status: n.status });
    });
    return out.sort((a, b) => a.depth - b.depth);
  }, [graph, depths, epicentre]);

  const selectedNode = selected >= 0 ? graph.nodes[selected] : null;
  const selectedIncidents = useMemo(() => {
    if (!selectedNode) return [];
    return incidentList.filter(
      (i) => i.service?.name === selectedNode.name || i.affectedServices.includes(selectedNode.name),
    );
  }, [incidentList, selectedNode]);

  const loading = services.data === null && services.error === null;

  return (
    <div className="space-y-5">
      {/* ------------------------------------------------------- header */}
      <header className="relative overflow-hidden rounded-2xl border border-border/60 bg-[radial-gradient(120%_140%_at_12%_-20%,color-mix(in_srgb,var(--accent)_16%,transparent),transparent_60%),radial-gradient(90%_120%_at_95%_10%,color-mix(in_srgb,var(--violet)_14%,transparent),transparent_55%)] px-5 py-6 sm:px-7">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.14]"
          style={{
            backgroundImage:
              "linear-gradient(color-mix(in srgb, var(--accent) 55%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, var(--accent) 55%, transparent) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
            maskImage: "radial-gradient(ellipse 75% 90% at 30% 0%, black, transparent 75%)",
          }}
          aria-hidden
        />
        <div className="relative z-[1] flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">
              <Boxes className="size-3.5" aria-hidden />
              Live topology
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">
              Digital twin
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-fg-muted">
              An explorable 3D digital twin of your service graph — real health, real
              dependencies, and a replayable failure-propagation wave.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <GlassButton
              variant="secondary"
              size="sm"
              onClick={replayWave}
              disabled={epicentre < 0}
              title={epicentre < 0 ? "No open incident to propagate" : "Replay failure wave"}
            >
              <RotateCcw className="size-3.5" aria-hidden />
              Replay failure wave
            </GlassButton>
            <Link
              href="/investigate"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "overflow-hidden",
              )}
            >
              <Zap className="size-3.5" aria-hidden />
              Open investigation
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </div>

        <dl className="relative z-[1] mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { k: "Services", v: loading ? "—" : String(stats.total), tone: "text-fg" },
            { k: "Critical", v: loading ? "—" : String(stats.critical), tone: "text-danger" },
            { k: "Degraded", v: loading ? "—" : String(stats.degraded), tone: "text-warning" },
            { k: "Open incidents", v: loading ? "—" : String(stats.open), tone: "text-fg" },
          ].map((s) => (
            <div key={s.k} className="rounded-xl border border-border/60 bg-bg/40 px-3.5 py-3">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-fg-subtle">
                {s.k}
              </dt>
              <dd className={`mt-1 font-display text-xl font-bold ${s.tone}`}>{s.v}</dd>
            </div>
          ))}
        </dl>
      </header>

      {services.error && (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {services.error}
        </p>
      )}

      {/* ------------------------------------------------------- body */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* canvas */}
        <GlassCard animate={false} className="min-h-[420px] overflow-hidden p-0 sm:min-h-[540px]">
          <div className="relative flex h-full min-h-[420px] flex-col sm:min-h-[540px]">
            {/* legend */}
            <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-wrap gap-3 rounded-full border border-border/70 bg-bg/85 px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-fg-muted">
              {(
                [
                  ["healthy", "Healthy"],
                  ["degraded", "Degraded"],
                  ["critical", "Critical"],
                ] as const
              ).map(([status, label]) => (
                <span key={status} className="flex items-center gap-1.5">
                  <span
                    className="size-2 rounded-full"
                    style={{ background: healthColor(status) }}
                    aria-hidden
                  />
                  {label}
                </span>
              ))}
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#8b5cf6]" aria-hidden />
                Epicentre
              </span>
            </div>

            {epicentre >= 0 && (
              <div className="pointer-events-none absolute right-4 top-4 z-10 flex items-center gap-2 rounded-full border border-danger/40 bg-danger/25 px-3.5 py-1.5 text-[11px] font-semibold text-danger">
                <AlertTriangle className="size-3.5" aria-hidden />
                Propagating from {graph.nodes[epicentre]?.name}
              </div>
            )}

            <div ref={canvasHost} className="relative z-[1] min-h-0 flex-1">
              {loading ? (
                <div className="flex h-full items-center justify-center">
                  <p className="animate-pulse-soft text-sm text-fg-subtle">Loading topology…</p>
                </div>
              ) : graph.nodes.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                  <p className="text-sm font-medium text-fg">No services registered</p>
                  <p className="max-w-xs text-xs text-fg-subtle">
                    The twin renders every service in your workspace. Add services to see the graph.
                  </p>
                </div>
              ) : webgl === false || reduceMotion ? (
                <TopologyFallback
                  graph={graph}
                  depths={depths}
                  epicentre={epicentre}
                  selected={selected}
                  hovered={hovered}
                  onSelect={setSelected}
                  onHover={setHovered}
                  waveKey={waveKey}
                  animate={!reduceMotion}
                  className="p-3"
                />
              ) : webgl === true ? (
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center">
                      <p className="animate-pulse-soft text-sm text-fg-subtle">Preparing 3D scene…</p>
                    </div>
                  }
                >
                  <TopologyScene
                    graph={graph}
                    depths={depths}
                    waveKey={waveKey}
                    epicentre={epicentre}
                    selected={selected}
                    hovered={hovered}
                    onSelect={setSelected}
                    onHover={setHovered}
                  />
                </Suspense>
              ) : (
                <div className="flex h-full items-center justify-center">
                  <p className="animate-pulse-soft text-sm text-fg-subtle">Detecting GPU…</p>
                </div>
              )}
            </div>

            <p className="relative z-[1] border-t border-border/60 px-4 py-2 text-[10px] text-fg-subtle">
              Drag to orbit · scroll to zoom · click a node to inspect. Edges are derived from
              service kind and tier; the wave replays the blast radius of the highest-severity open
              incident.
            </p>
          </div>
        </GlassCard>

        {/* side rail */}
        <aside className="space-y-4">
          {/* inspector */}
          <GlassCard animate={false} className="p-0">
            <GlassCardHeader className="pb-3">
              <GlassCardTitle className="flex items-center gap-2 text-sm">
                <Activity className="size-4 text-accent" aria-hidden />
                Node inspector
              </GlassCardTitle>
            </GlassCardHeader>
            <div className="px-5 pb-5">
              {!selectedNode ? (
                <p className="text-xs leading-relaxed text-fg-subtle">
                  Select a node in the twin to see its health, tier, replicas, blast radius and open
                  incidents.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-mono text-sm font-semibold text-fg">
                      {selectedNode.name}
                    </p>
                    <Badge
                      className="shrink-0"
                      style={{
                        color: healthColor(selectedNode.status),
                        borderColor: `color-mix(in srgb, ${healthColor(selectedNode.status)} 45%, transparent)`,
                        background: `color-mix(in srgb, ${healthColor(selectedNode.status)} 12%, transparent)`,
                      }}
                    >
                      {selectedNode.status}
                    </Badge>
                  </div>

                  <dl className="grid grid-cols-2 gap-2 text-xs">
                    {[
                      ["Kind", selectedNode.kind],
                      ["Tier", selectedNode.tier],
                      ["Replicas", String(selectedNode.meta?.replicas ?? "—")],
                      ["Language", selectedNode.meta?.language ?? "—"],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded-lg border border-border/60 bg-bg/40 px-2.5 py-2">
                        <dt className="text-[10px] uppercase tracking-wide text-fg-subtle">{k}</dt>
                        <dd className="mt-0.5 truncate font-medium text-fg">{v}</dd>
                      </div>
                    ))}
                  </dl>

                  <div className="rounded-lg border border-border/60 bg-bg/40 px-3 py-2.5">
                    <p className="text-[10px] uppercase tracking-wide text-fg-subtle">
                      Incidents at this node
                    </p>
                    {selectedIncidents.length === 0 ? (
                      <p className="mt-1 text-xs text-fg-muted">None — this node is quiet.</p>
                    ) : (
                      <ul className="mt-1.5 space-y-1.5">
                        {selectedIncidents.slice(0, 4).map((i) => (
                          <li key={i.id}>
                            <Link
                              href={`/incidents/${i.id}`}
                              className="group flex items-start gap-2 text-xs text-fg-muted transition-colors hover:text-fg"
                            >
                              <span
                                className="mt-1 size-1.5 shrink-0 rounded-full"
                                style={{
                                  background:
                                    (SEVERITY_RANK[i.severity] ?? 9) <= 1
                                      ? "var(--danger)"
                                      : "var(--warning)",
                                }}
                                aria-hidden
                              />
                              <span className="line-clamp-2 group-hover:underline">
                                <span className="font-mono">{i.identifier}</span> · {i.title}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <Link
                      href={`/incidents?service=${encodeURIComponent(selectedNode.name)}`}
                      className={cn(
                        buttonVariants({ variant: "secondary", size: "sm" }),
                        "flex-1 overflow-hidden",
                      )}
                    >
                      Incidents
                      <ArrowUpRight className="size-3.5" aria-hidden />
                    </Link>
                    <Link
                      href={`/services/${selectedNode.id}`}
                      className={cn(
                        buttonVariants({ variant: "ghost", size: "sm" }),
                        "flex-1 overflow-hidden",
                      )}
                    >
                      Service detail
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </GlassCard>

          {/* blast radius */}
          <GlassCard animate={false} className="p-0">
            <GlassCardHeader className="pb-3">
              <GlassCardTitle className="flex items-center gap-2 text-sm">
                <Share2 className="size-4 text-violet" aria-hidden />
                Blast radius
              </GlassCardTitle>
            </GlassCardHeader>
            <div className="px-5 pb-5">
              {epicentre < 0 ? (
                <p className="text-xs leading-relaxed text-fg-subtle">
                  No open incident — nothing is propagating. Every node is at rest.
                </p>
              ) : blastRadius.length === 0 ? (
                <p className="text-xs text-fg-muted">
                  The epicentre has no downstream dependencies in this graph.
                </p>
              ) : (
                <ol className="space-y-1.5">
                  {blastRadius.slice(0, 7).map((n) => (
                    <li key={n.name} className="flex items-center gap-2 text-xs">
                      <span
                        className="size-1.5 shrink-0 rounded-full"
                        style={{ background: healthColor(n.status) }}
                        aria-hidden
                      />
                      <span className="truncate font-mono text-fg-muted">{n.name}</span>
                      <span className="ml-auto shrink-0 rounded-full border border-border px-1.5 py-px font-mono text-[10px] text-fg-subtle">
                        {n.depth} hop{n.depth > 1 ? "s" : ""}
                      </span>
                    </li>
                  ))}
                  {blastRadius.length > 7 && (
                    <li className="text-[11px] text-fg-subtle">
                      +{blastRadius.length - 7} more downstream
                    </li>
                  )}
                </ol>
              )}
            </div>
          </GlassCard>

          {/* open incidents */}
          <GlassCard animate={false} className="p-0">
            <GlassCardHeader className="pb-3">
              <GlassCardTitle className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <AlertTriangle className="size-4 text-warning" aria-hidden />
                  Open incidents
                </span>
                <Link href="/incidents" className="text-[11px] text-accent hover:underline">
                  View all
                </Link>
              </GlassCardTitle>
            </GlassCardHeader>
            <div className="px-5 pb-5">
              {incidents.error ? (
                <p className="text-xs text-danger">{incidents.error}</p>
              ) : incidentList.filter(isOpenIncident).length === 0 ? (
                <div className="text-xs text-fg-muted">
                  {loading ? <Skeleton className="h-4 w-40" /> : "All clear — no open incidents."}
                </div>
              ) : (
                <ul className="space-y-2">
                  {incidentList
                    .filter(isOpenIncident)
                    .slice(0, 4)
                    .map((i) => (
                      <li key={i.id}>
                        <Link
                          href={`/incidents/${i.id}`}
                          className="group block rounded-lg border border-border/60 bg-bg/40 px-3 py-2 transition-colors hover:border-accent/40"
                        >
                          <span className="flex items-center gap-2">
                            <span
                              className="size-1.5 shrink-0 rounded-full"
                              style={{
                                background:
                                  (SEVERITY_RANK[i.severity] ?? 9) <= 1
                                    ? "var(--danger)"
                                    : (SEVERITY_RANK[i.severity] ?? 9) === 2
                                      ? "var(--warning)"
                                      : "var(--accent)",
                              }}
                              aria-hidden
                            />
                            <span className="font-mono text-[11px] text-fg-subtle">
                              {i.identifier}
                            </span>
                            <Badge className="ml-auto text-[9px]">{i.status}</Badge>
                          </span>
                          <span className="mt-1 block truncate text-xs text-fg-muted group-hover:text-fg">
                            {i.title}
                          </span>
                        </Link>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </GlassCard>
        </aside>
      </div>
    </div>
  );
}
