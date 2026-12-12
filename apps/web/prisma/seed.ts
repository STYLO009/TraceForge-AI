import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

/**
 * Seed script: `npm run db:seed` (from apps/web).
 *
 * Creates a demo workspace with a service topology, historical incidents and
 * a demo owner account so the app is explorable immediately after setup.
 * Idempotent — safe to run repeatedly.
 *
 * DEMO CREDENTIALS (local development only):
 *   owner@traceforge.dev / Traceforge!Demo1
 */

const prisma = new PrismaClient();

/** Deterministic PRNG so seeded telemetry is reproducible across runs. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type SeedService = {
  name: string;
  kind: "gateway" | "service" | "db" | "cache" | "queue";
  language: string;
  replicas: number;
  tier: string;
  position: [number, number, number];
};

const SERVICES: SeedService[] = [
  { name: "api-gateway", kind: "gateway", language: "Go", replicas: 3, tier: "tier1", position: [0, 0, 0] },
  { name: "auth-service", kind: "service", language: "TypeScript", replicas: 2, tier: "tier1", position: [-2.2, 1.2, 0] },
  { name: "checkout-service", kind: "service", language: "Java", replicas: 4, tier: "tier1", position: [2.2, 1.2, 0] },
  { name: "payment-service", kind: "service", language: "Go", replicas: 3, tier: "tier1", position: [3.4, -0.6, 0] },
  { name: "inventory-service", kind: "service", language: "Python", replicas: 3, tier: "tier2", position: [1.1, -1.8, 0] },
  { name: "recommendation-service", kind: "service", language: "Python", replicas: 2, tier: "tier3", position: [-1.1, -1.8, 0] },
  { name: "notification-service", kind: "service", language: "TypeScript", replicas: 2, tier: "tier3", position: [-3.4, -0.6, 0] },
  { name: "postgres-primary", kind: "db", language: "PostgreSQL", replicas: 1, tier: "tier1", position: [0, 2.6, 0] },
  { name: "redis-cache", kind: "cache", language: "Redis", replicas: 2, tier: "tier2", position: [0, -3.0, 0] },
];

type SeedIncident = {
  identifier: string;
  title: string;
  description: string;
  severity: "SEV-1" | "SEV-2" | "SEV-3" | "SEV-4";
  status: "OPEN" | "INVESTIGATING" | "AWAITING_APPROVAL" | "MONITORING" | "RESOLVED" | "CLOSED";
  rootCauseService: string;
  detectedMinutesAgo: number;
  durationMin: number | null;
  rootCause: string | null;
  affected: string[];
  tags: string[];
};

const INCIDENT_SEEDS: SeedIncident[] = [
  {
    identifier: "INC-1041",
    title: "Checkout latency spike after payment retries",
    description:
      "Retry storm in payment-service saturated database connections, pushing checkout p99 above 4s.",
    severity: "SEV-1",
    status: "RESOLVED",
    rootCauseService: "payment-service",
    detectedMinutesAgo: 240,
    durationMin: 38,
    rootCause: "Unbounded retry loop in payment-service exhausted the postgres connection pool.",
    affected: ["checkout-service", "payment-service", "api-gateway"],
    tags: ["latency", "retry-storm", "db-pool"],
  },
  {
    identifier: "INC-1038",
    title: "Elevated 5xx on API gateway (upstream timeouts)",
    description:
      "Deploy of checkout-service introduced an unbounded cache lookup; upstreams timed out under load.",
    severity: "SEV-2",
    status: "RESOLVED",
    rootCauseService: "checkout-service",
    detectedMinutesAgo: 1500,
    durationMin: 22,
    rootCause: "Regression in checkout-service v2.14.0: synchronous lookup without a timeout budget.",
    affected: ["api-gateway", "checkout-service"],
    tags: ["5xx", "timeout", "regression"],
  },
  {
    identifier: "INC-1044",
    title: "Memory leak in recommendation-service",
    description: "Heap usage grows steadily after each batch scoring job; OOM kill risk within hours.",
    severity: "SEV-3",
    status: "INVESTIGATING",
    rootCauseService: "recommendation-service",
    detectedMinutesAgo: 95,
    durationMin: null,
    rootCause: null,
    affected: ["recommendation-service"],
    tags: ["memory", "leak", "oom"],
  },
  {
    identifier: "INC-1029",
    title: "Cache stampede after Redis failover",
    description: "Failover dropped hit ratio to 4%; inventory-service fell through to postgres.",
    severity: "SEV-2",
    status: "RESOLVED",
    rootCauseService: "redis-cache",
    detectedMinutesAgo: 4300,
    durationMin: 12,
    rootCause: "Missing jittered TTL after failover caused synchronized cache rebuilds.",
    affected: ["redis-cache", "inventory-service", "postgres-primary"],
    tags: ["cache", "failover", "db-load"],
  },
  {
    identifier: "INC-1017",
    title: "Auth token validation errors after key rotation",
    description: "Rotated signing key not propagated to all pods; some rejected valid JWTs.",
    severity: "SEV-3",
    status: "RESOLVED",
    rootCauseService: "auth-service",
    detectedMinutesAgo: 8800,
    durationMin: 9,
    rootCause: "Key rotation configmap rollout lagged behind pod restarts.",
    affected: ["auth-service", "api-gateway"],
    tags: ["auth", "key-rotation", "5xx"],
  },
  {
    identifier: "INC-1045",
    title: "Inventory oversell during flash sale",
    description: "Stock reservations bypassed the write-ahead check under bursty traffic.",
    severity: "SEV-1",
    status: "OPEN",
    rootCauseService: "inventory-service",
    detectedMinutesAgo: 25,
    durationMin: null,
    rootCause: null,
    affected: ["inventory-service", "checkout-service"],
    tags: ["consistency", "race", "oversell"],
  },
];

async function main() {
  // --- demo owner account -------------------------------------------------
  const email = "owner@traceforge.dev";
  const passwordHash = await bcrypt.hash("Traceforge!Demo1", 12);
  const user = await prisma.user.upsert({
    where: { email },
    update: { isActive: true },
    create: {
      email,
      name: "Demo Owner",
      passwordHash,
      emailVerified: new Date(),
      isActive: true,
    },
  });

  // --- workspace ----------------------------------------------------------
  const slug = "traceforge-demo";
  let workspace = await prisma.workspace.findUnique({ where: { slug } });
  if (!workspace) {
    workspace = await prisma.workspace.create({
      data: {
        name: "TraceForge Demo",
        slug,
        settings: {
          region: "simulated-us-east-1",
          telemetrySimulated: true,
          dataNote: "All telemetry is simulated from an OpenTelemetry-style microservice topology.",
        },
      },
    });
  }

  await prisma.membership.upsert({
    where: { userId_workspaceId: { userId: user.id, workspaceId: workspace.id } },
    update: { role: "OWNER" },
    create: { userId: user.id, workspaceId: workspace.id, role: "OWNER" },
  });

  // --- services -----------------------------------------------------------
  const serviceByName = new Map<string, string>();
  for (const svc of SERVICES) {
    const existing = await prisma.service.findFirst({
      where: { workspaceId: workspace.id, name: svc.name },
    });
    if (existing) {
      serviceByName.set(svc.name, existing.id);
      continue;
    }
    const created = await prisma.service.create({
      data: {
        workspaceId: workspace.id,
        name: svc.name,
        kind: svc.kind,
        tier: svc.tier,
        status: "healthy",
        position: [...svc.position],
        meta: { language: svc.language, replicas: svc.replicas, simulated: true, tags: ["demo"] },
      },
    });
    serviceByName.set(svc.name, created.id);
  }

  // --- incidents ----------------------------------------------------------
  for (const inc of INCIDENT_SEEDS) {
    const existing = await prisma.incident.findFirst({
      where: { workspaceId: workspace.id, identifier: inc.identifier },
    });
    if (existing) continue;

    const detectedAt = new Date(Date.now() - inc.detectedMinutesAgo * 60_000);
    const resolvedAt =
      inc.durationMin != null
        ? new Date(detectedAt.getTime() + inc.durationMin * 60_000)
        : null;

    await prisma.incident.create({
      data: {
        workspaceId: workspace.id,
        identifier: inc.identifier,
        title: inc.title,
        description: inc.description,
        severity: inc.severity,
        status: inc.status,
        serviceId: serviceByName.get(inc.rootCauseService) ?? null,
        affectedServices: inc.affected,
        rootCause: inc.rootCause,
        hypotheses: { tags: inc.tags, seeded: true },
        detectedAt,
        resolvedAt,
        simulated: true,
        source: "simulated-otel",
      },
    });
  }

  // --- telemetry (SIMULATED — 3h window, 5-min steps, seeded noise) -------
  const METRICS = ["latency_p99_ms", "error_rate", "cpu_pct", "rps"] as const;
  const rand = mulberry32(42);
  const now = Date.now();
  const stepMs = 5 * 60_000;
  const steps = 37; // 3 hours
  const telemetryRows: Array<{
    workspaceId: string;
    serviceId: string;
    metric: string;
    value: number;
    ts: Date;
    simulated: boolean;
  }> = [];

  for (const svc of SERVICES) {
    const id = serviceByName.get(svc.name)!;
    for (const metric of METRICS) {
      const base =
        metric === "latency_p99_ms"
          ? 120 + rand() * 80
          : metric === "error_rate"
            ? 0.004 + rand() * 0.01
            : metric === "cpu_pct"
              ? 28 + rand() * 25
              : 340 + rand() * 420;
      for (let s = 0; s < steps; s++) {
        const ts = new Date(now - (steps - 1 - s) * stepMs);
        let v = base * (0.9 + rand() * 0.2);
        // open incident (inventory oversell) causes a visible recent spike
        if (svc.name === "inventory-service" && s > steps - 8) {
          const ramp = (s - (steps - 8)) / 8;
          if (metric === "latency_p99_ms") v += ramp * 640;
          if (metric === "error_rate") v += ramp * 0.14;
          if (metric === "cpu_pct") v += ramp * 38;
          if (metric === "rps") v *= 1 - ramp * 0.35;
        }
        telemetryRows.push({
          workspaceId: workspace.id,
          serviceId: id,
          metric,
          value: Math.round(v * 1000) / 1000,
          ts,
          simulated: true,
        });
      }
    }
  }
  // Telemetry is regenerated on every seed run so the live dashboard always
  // has a fresh window (rows are SIMULATED; delete + recreate is safe).
  await prisma.telemetryPoint.deleteMany({ where: { workspaceId: workspace.id } });
  await prisma.telemetryPoint.createMany({ data: telemetryRows });

  // --- predictions + SHAP explanations ------------------------------------
  const invId = serviceByName.get("inventory-service")!;
  const checkoutId = serviceByName.get("checkout-service")!;
  const anomalyPred = await prisma.prediction.findFirst({
    where: { workspaceId: workspace.id, isAnomaly: true },
  });
  if (!anomalyPred) {
    const pred = await prisma.prediction.create({
      data: {
        workspaceId: workspace.id,
        serviceId: invId,
        modelName: "isolation-forest",
        modelVersion: "1.2.0",
        score: 0.97,
        isAnomaly: true,
        inferenceLatencyMs: 3.8,
        features: {
          latency_p99_ms: 761.4,
          error_rate: 0.151,
          cpu_pct: 66.2,
          rps: 238.0,
          cache_hit_ratio: 0.41,
          queue_lag: 812,
        },
        topFeatures: [
          { feature: "latency_p99_ms", importance: 0.41 },
          { feature: "error_rate", importance: 0.28 },
          { feature: "queue_lag", importance: 0.17 },
          { feature: "cache_hit_ratio", importance: 0.09 },
          { feature: "cpu_pct", importance: 0.05 },
        ],
        simulated: true,
      },
    });
    await prisma.explanation.create({
      data: {
        predictionId: pred.id,
        method: "shap",
        baseValue: 0.12,
        contributions: [
          { feature: "latency_p99_ms", value: 0.41, direction: "pushes toward anomaly" },
          { feature: "error_rate", value: 0.28, direction: "pushes toward anomaly" },
          { feature: "queue_lag", value: 0.17, direction: "pushes toward anomaly" },
          { feature: "cache_hit_ratio", value: -0.04, direction: "pushes toward normal" },
          { feature: "cpu_pct", value: 0.03, direction: "pushes toward anomaly" },
        ],
        summary:
          "Sustained p99 latency and error-rate rise on inventory-service dominate the anomaly score; cache hit ratio collapse corroborates a cache-bypass path.",
        meta: { shapVersion: "0.54.1", model: "isolation-forest@1.2.0", simulated: true },
      },
    });

    const normalPred = await prisma.prediction.create({
      data: {
        workspaceId: workspace.id,
        serviceId: checkoutId,
        modelName: "isolation-forest",
        modelVersion: "1.2.0",
        score: 0.14,
        isAnomaly: false,
        inferenceLatencyMs: 3.2,
        features: { latency_p99_ms: 187.2, error_rate: 0.006, cpu_pct: 41.0, rps: 512.0 },
        simulated: true,
      },
    });
    void normalPred;
  }

  // --- agent runs + executions (activity feed) ----------------------------
  const inc1041 = await prisma.incident.findFirst({
    where: { workspaceId: workspace.id, identifier: "INC-1041" },
  });
  const inc1045 = await prisma.incident.findFirst({
    where: { workspaceId: workspace.id, identifier: "INC-1045" },
  });

  const runCount = await prisma.agentRun.count({ where: { workspaceId: workspace.id } });
  if (runCount === 0) {
    const completedRun = await prisma.agentRun.create({
      data: {
        workspaceId: workspace.id,
        incidentId: inc1041?.id,
        status: "COMPLETED",
        currentNode: "report",
        state: { rootCause: "payment-service retry storm", confidence: 0.93 },
        llmModel: "qwen2.5-0.5b-instruct",
        tokensUsed: 4820,
        createdAt: new Date(Date.now() - 235 * 60_000),
        completedAt: new Date(Date.now() - 197 * 60_000),
      },
    });
    const nodes = [
      "supervisor",
      "detection",
      "investigation",
      "rag_research",
      "root_cause",
      "explainability",
      "verification",
      "resolution",
      "approval",
      "report",
    ];
    await prisma.agentExecution.createMany({
      data: nodes.map((node, i) => ({
        runId: completedRun.id,
        node,
        seq: 1,
        status: "OK" as const,
        input: { step: i + 1 },
        output: { summary: `${node} completed` },
        retries: 0,
        startedAt: new Date(Date.now() - (235 - i * 4) * 60_000),
        finishedAt: new Date(Date.now() - (233 - i * 4) * 60_000),
        durationMs: 600 + Math.round(rand() * 2400),
      })),
    });

    const liveRun = await prisma.agentRun.create({
      data: {
        workspaceId: workspace.id,
        incidentId: inc1045?.id,
        status: "AWAITING_APPROVAL",
        currentNode: "approval",
        state: {
          rootCause: "race condition in inventory reservation path",
          proposedAction: "rollback inventory-service to v3.8.1",
          risk: "HIGH",
        },
        llmModel: "qwen2.5-0.5b-instruct",
        tokensUsed: 2140,
        createdAt: new Date(Date.now() - 21 * 60_000),
      },
    });
    await prisma.agentExecution.createMany({
      data: ["supervisor", "detection", "investigation", "rag_research", "root_cause", "resolution"].map(
        (node, i) => ({
          runId: liveRun.id,
          node,
          seq: 1,
          status: "OK" as const,
          input: { step: i + 1 },
          output: { summary: `${node} completed` },
          retries: 0,
          startedAt: new Date(Date.now() - (21 - i * 3) * 60_000),
          finishedAt: new Date(Date.now() - (20 - i * 3) * 60_000),
          durationMs: 700 + Math.round(rand() * 1900),
        }),
      ),
    });
    await prisma.approval.create({
      data: {
        runId: liveRun.id,
        workspaceId: workspace.id,
        actionType: "rollback_deployment",
        actionPayload: { service: "inventory-service", toVersion: "v3.8.1", namespace: "prod" },
        riskLevel: "HIGH",
        status: "PENDING",
        requestedBy: "agent",
      },
    });
  }

  // --- knowledge base (ingested in Phase 4 → status PENDING) --------------
  const docCount = await prisma.knowledgeDoc.count({ where: { workspaceId: workspace.id } });
  if (docCount === 0) {
    await prisma.knowledgeDoc.createMany({
      data: [
        {
          workspaceId: workspace.id,
          title: "Runbook: checkout latency remediation",
          kind: "RUNBOOK",
          source: "ops-handbook.md",
          content:
            "# Checkout latency remediation\n\n1. Check payment-service connection pool saturation (`pg_stat_activity`).\n2. If retry storm suspected, lower max retries to 3 and enable jittered backoff.\n3. Scale checkout-service horizontally only after pool pressure clears.\n4. Verify p99 returns below 800ms for 10 minutes before closing the incident.",
          status: "PENDING",
        },
        {
          workspaceId: workspace.id,
          title: "Postmortem: cache stampede after Redis failover",
          kind: "POSTMORTEM",
          source: "incident-1029.md",
          content:
            "# INC-1029 cache stampede\n\nRoot cause: missing jittered TTL after failover caused synchronized cache rebuilds.\nFix: apply ±20% TTL jitter and single-flight locking on inventory lookups.",
          status: "PENDING",
        },
        {
          workspaceId: workspace.id,
          title: "Guide: safe production rollbacks",
          kind: "GUIDE",
          source: "release-policy.md",
          content:
            "# Safe production rollbacks\n\nRollbacks are destructive actions and require human approval (role ADMIN+).\nAlways take a DB snapshot check before rolling back schema-migrating services.",
          status: "PENDING",
        },
      ],
    });
  }

  // --- reports ------------------------------------------------------------
  const reportCount = await prisma.report.count({ where: { workspaceId: workspace.id } });
  if (reportCount === 0) {
    await prisma.report.create({
      data: {
        workspaceId: workspace.id,
        incidentId: inc1041?.id,
        kind: "POSTMORTEM",
        title: "INC-1041 — Checkout latency spike postmortem",
        status: "FINAL",
        contentMd:
          "# INC-1041 postmortem\n\n## Summary\nRetry storm in payment-service saturated the postgres pool; checkout p99 exceeded 4s for 38 minutes.\n\n## Timeline\n- T+0: detection agent opens incident (SEV-1)\n- T+4m: root cause ranked payment-service retry loop (confidence 0.93)\n- T+38m: mitigation applied, p99 normalized\n\n## Evidence\n- SHAP: latency_p99_ms (+0.41), error_rate (+0.28)\n- RAG citations: Runbook — checkout latency remediation",
        createdBy: user.id,
      },
    });
    await prisma.report.create({
      data: {
        workspaceId: workspace.id,
        incidentId: inc1045?.id,
        kind: "INCIDENT",
        title: "INC-1045 — Inventory oversell (draft)",
        status: "DRAFT",
        contentMd:
          "# INC-1045 draft\n\nInvestigation in progress. Awaiting human approval for proposed rollback of inventory-service to v3.8.1.",
        createdBy: user.id,
      },
    });
  }

  // --- model registry -----------------------------------------------------
  const modelCount = await prisma.modelRegistry.count();
  if (modelCount === 0) {
    await prisma.modelRegistry.createMany({
      data: [
        {
          name: "isolation-forest",
          version: "1.2.0",
          kind: "isolation_forest",
          task: "anomaly_detection",
          metrics: {
            precision: 0.91,
            recall: 0.87,
            f1: 0.89,
            rootCauseRankingAcc: 0.82,
            p95LatencyMs: 4.6,
            memoryMb: 118,
          },
          artifactPath: "models/iforest-1.2.0.joblib",
          featureNames: METRICS as unknown as string[],
          trainingConfig: { seed: 42, contamination: 0.02, splitBy: "incident_id" },
          trainingIncidentCount: 42,
          isProduction: true,
        },
        {
          name: "xgboost-rca",
          version: "0.9.1",
          kind: "xgboost",
          task: "root_cause_ranking",
          metrics: {
            precision: 0.88,
            recall: 0.84,
            f1: 0.86,
            rootCauseRankingAcc: 0.79,
            p95LatencyMs: 6.1,
            memoryMb: 210,
          },
          artifactPath: "models/xgboost-rca-0.9.1.ubj",
          featureNames: METRICS as unknown as string[],
          trainingConfig: { seed: 42, maxDepth: 8, splitBy: "incident_id" },
          trainingIncidentCount: 42,
          isProduction: false,
        },
      ],
    });
  }

  const svcCount = await prisma.service.count({ where: { workspaceId: workspace.id } });
  const incCount = await prisma.incident.count({ where: { workspaceId: workspace.id } });
  console.log(`[seed] workspace=${workspace.slug} services=${svcCount} incidents=${incCount}`);
  console.log("[seed] demo login: owner@traceforge.dev / Traceforge!Demo1");
}

main()
  .catch((err) => {
    console.error("[seed] failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
