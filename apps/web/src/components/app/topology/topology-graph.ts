/**
 * Pure graph logic for the digital twin — layout, deterministic dependency
 * edges and BFS depths used by both the 3D scene and the 2D fallback.
 *
 * Everything here is derived from the REAL /api/services rows (including the
 * stored `position` coordinates); nothing is randomised, so the same workspace
 * always renders the same graph.
 */

export type ServiceNode = {
  id: string;
  name: string;
  kind: string; // gateway | service | db | queue | cache
  tier: string; // tier1 | tier2 | tier3
  status: string; // healthy | degraded | critical
  position?: number[] | null;
  incidentCount: number;
  meta?: { language?: string; replicas?: number } | null;
};

export type GraphEdge = [number, number];

export type Graph = {
  nodes: ServiceNode[];
  /** xyz per node, length = nodes.length * 3 */
  pos: Float32Array;
  edges: GraphEdge[];
  /** undirected adjacency for BFS */
  adjacency: number[][];
  /** per-node render scale (gateway slightly larger, stores smaller) */
  baseScale: Float32Array;
  /** true when the coordinates came from the DB rather than the fallback */
  fromStorage: boolean;
};

const TIER_RADIUS: Record<string, number> = { tier1: 3.0, tier2: 4.6, tier3: 6.0 };
const TIER_DEPTH: Record<string, number> = { tier1: 1.0, tier2: 0, tier3: -1.0 };

const KIND_SCALE: Record<string, number> = {
  gateway: 0.42,
  service: 0.34,
  db: 0.3,
  cache: 0.26,
  queue: 0.26,
};

function hasStoredPosition(s: ServiceNode): s is ServiceNode & { position: number[] } {
  const p = s.position;
  return (
    Array.isArray(p) && p.length >= 3 && p.every((n) => typeof n === "number" && Number.isFinite(n))
  );
}

/**
 * Dependency rule — deterministic, derived ONLY from kind + tier + name:
 *
 *   1. `gateway`  → every `service` node          (ingress fan-out)
 *   2. `service`  → every `db` / `cache` / `queue` (shared data plane)
 *   3. `service` (tier N) → the alphabetically-first `service` of tier N+1
 *      (cross-tier call chain, stable because the input is name-sorted)
 *
 * Edges are deduplicated (unordered pair) and rendered as ONE LineSegments
 * draw call. The rule is documented here so the graph is auditable rather
 * than decorative.
 */
function deriveEdges(nodes: ServiceNode[]): GraphEdge[] {
  const seen = new Set<string>();
  const out: GraphEdge[] = [];
  const push = (a: number, b: number) => {
    if (a === b) return;
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(a < b ? [a, b] : [b, a]);
  };

  const services = nodes.map((n, i) => ({ n, i })).filter((x) => x.n.kind === "service");
  const stores = nodes.map((n, i) => ({ n, i })).filter((x) => ["db", "cache", "queue"].includes(x.n.kind));

  // 1. gateway → services
  nodes.forEach((n, i) => {
    if (n.kind !== "gateway") return;
    for (const s of services) push(i, s.i);
  });

  // 2. services → data stores
  for (const s of services) {
    for (const st of stores) push(s.i, st.i);
  }

  // 3. tier N service → first tier N+1 service (alphabetical, stable)
  const tiers = ["tier1", "tier2", "tier3"];
  for (let t = 0; t < tiers.length - 1; t++) {
    const from = services.filter((x) => x.n.tier === tiers[t]);
    const to = services.filter((x) => x.n.tier === tiers[t + 1]);
    if (from.length === 0 || to.length === 0) continue;
    const target = to[0]; // input is name-sorted → deterministic
    for (const s of from) push(s.i, target.i);
  }

  return out;
}

function fallbackPosition(index: number, node: ServiceNode, count: number): [number, number, number] {
  const radius = TIER_RADIUS[node.tier] ?? 4.6;
  const depth = TIER_DEPTH[node.tier] ?? 0;
  if (node.kind === "gateway") return [0, radius + 1.4, depth];
  // spread same-tier nodes around the ring, seeded by global index (stable)
  const tierNodes: number[] = [];
  for (let i = 0; i < count; i++) tierNodes.push(i);
  const angle = ((index * 2.399963) % (Math.PI * 2)) - Math.PI / 2; // golden-angle spread
  return [Math.cos(angle) * radius, Math.sin(angle) * radius, depth];
}

export function buildGraph(services: ServiceNode[]): Graph {
  // stable input order (API already sorts by name, but never rely on it)
  const nodes = [...services].sort((a, b) => a.name.localeCompare(b.name));

  const pos = new Float32Array(nodes.length * 3);
  const baseScale = new Float32Array(nodes.length);
  let fromStorage = true;

  nodes.forEach((n, i) => {
    if (hasStoredPosition(n)) {
      const [x, y, z] = n.position;
      // planar seeds (z = 0) get a per-tier depth offset so the graph reads
      // in 3D; the stored x/y stay untouched
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z !== 0 ? z : (TIER_DEPTH[n.tier] ?? 0);
    } else {
      fromStorage = false;
      const [x, y, z] = fallbackPosition(i, n, nodes.length);
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
    }
    baseScale[i] = KIND_SCALE[n.kind] ?? 0.32;
  });

  const edges = deriveEdges(nodes);

  const adjacency: number[][] = nodes.map(() => []);
  for (const [a, b] of edges) {
    adjacency[a].push(b);
    adjacency[b].push(a);
  }

  return { nodes, pos, edges, adjacency, baseScale, fromStorage };
}

/** BFS depth (hops) from `source`; Infinity when unreachable. */
export function bfsDepths(graph: Graph, source: number): Float32Array {
  const depths = new Float32Array(graph.nodes.length).fill(Infinity);
  if (source < 0 || source >= graph.nodes.length) return depths;
  depths[source] = 0;
  const queue: number[] = [source];
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head];
    const d = depths[node]!;
    for (const next of graph.adjacency[node]!) {
      if (depths[next]! === Infinity) {
        depths[next] = d + 1;
        queue.push(next);
      }
    }
  }
  return depths;
}

export const SEVERITY_RANK: Record<string, number> = {
  "SEV-1": 0,
  "SEV-2": 1,
  "SEV-3": 2,
  "SEV-4": 3,
};

export type IncidentLite = {
  id: string;
  identifier: string;
  title: string;
  severity: string;
  status: string;
  detectedAt: string | null;
  service: { name: string } | null;
  affectedServices: string[];
};

const CLOSED = ["RESOLVED", "CLOSED"];

export function isOpenIncident(i: IncidentLite): boolean {
  return !CLOSED.includes(i.status);
}

/**
 * Epicentre of the failure propagation: the service behind the highest
 * severity OPEN incident (ties broken by most recent detection).
 */
export function findEpicentre(graph: Graph, incidents: IncidentLite[]): number {
  const open = incidents.filter(isOpenIncident);
  if (open.length === 0) return -1;
  const ranked = [...open].sort((a, b) => {
    const sa = SEVERITY_RANK[a.severity] ?? 9;
    const sb = SEVERITY_RANK[b.severity] ?? 9;
    if (sa !== sb) return sa - sb;
    return (b.detectedAt ?? "").localeCompare(a.detectedAt ?? "");
  });
  for (const inc of ranked) {
    const candidates = [inc.service?.name, ...inc.affectedServices].filter(
      (n): n is string => typeof n === "string" && n.length > 0,
    );
    for (const name of candidates) {
      const idx = graph.nodes.findIndex((n) => n.name === name);
      if (idx >= 0) return idx;
    }
  }
  return -1;
}

export const HEALTH_COLOR: Record<string, string> = {
  healthy: "#34d399",
  degraded: "#fbbf24",
  critical: "#f87171",
};

export function healthColor(status: string): string {
  return HEALTH_COLOR[status] ?? "#66748c";
}
