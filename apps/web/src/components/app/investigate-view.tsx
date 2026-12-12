"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  CheckCircle2,
  ChevronRight,
  GitBranch,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  GlassCard,
  GlassCardContent,
  GlassCardDescription,
  GlassCardHeader,
  GlassCardTitle,
} from "@/components/glass/glass-card";
import { Skeleton } from "@/components/ui/skeleton";
import { usePoll } from "@/components/app/use-poll";
import { cn, timeAgo } from "@/lib/utils";

/**
 * Investigation timeline — node-by-node view of real agent runs stored in
 * Postgres, including the human approval gate for destructive recovery.
 * Launching new runs is wired to the LangGraph graph in Phase 4; this surface
 * shows only what actually ran.
 */

/** Canonical ten-stage graph order (matches the agent implementation). */
const GRAPH_NODES = [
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

type Execution = {
  id: string;
  node: string;
  seq: number;
  status: string;
  output: { summary?: string } | null;
  retries: number;
  startedAt: string | null;
  durationMs: number | null;
};

type Approval = {
  id: string;
  status: string;
  actionType: string;
  actionPayload: Record<string, unknown>;
  riskLevel: string;
  requestedAt: string;
  requestedBy: string;
  decidedAt: string | null;
  decisionReason: string | null;
};

type RunListItem = {
  id: string;
  status: string;
  currentNode: string | null;
  llmModel: string | null;
  tokensUsed: number;
  createdAt: string;
  completedAt: string | null;
  nodeCount: number;
  okNodeCount: number;
  approval: { id: string; status: string; riskLevel: string; actionType: string } | null;
  incident: { id: string; identifier: string; title: string; severity: string } | null;
};

type RunsResp = { runs: RunListItem[]; canApprove: boolean; canInvestigate: boolean };

type RunDetailResp = {
  run: {
    id: string;
    status: string;
    graphName: string;
    currentNode: string | null;
    state: Record<string, unknown>;
    llmModel: string | null;
    tokensUsed: number;
    error: string | null;
    createdAt: string;
    completedAt: string | null;
    executions: Execution[];
  };
  approval: Approval | null;
  incident: {
    id: string;
    identifier: string;
    title: string;
    severity: string;
    status: string;
    rootCause: string | null;
    hypotheses: { tags?: string[] } | null;
    affectedServices: string[] | null;
  } | null;
  canApprove: boolean;
};

const NODE_STATUS_TONE: Record<string, string> = {
  OK: "bg-success shadow-[0_0_8px_color-mix(in_srgb,var(--success)_60%,transparent)]",
  RETRY: "bg-warning shadow-[0_0_8px_color-mix(in_srgb,var(--warning)_60%,transparent)]",
  ERROR: "bg-danger shadow-[0_0_8px_color-mix(in_srgb,var(--danger)_60%,transparent)]",
  SKIPPED: "bg-fg-subtle",
};

function prettyNode(node: string) {
  return node.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function fmtDuration(ms: number | null) {
  if (ms == null) return "—";
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;
}

/* ------------------------------------------------------------- view */

export function InvestigateView() {
  const { data, error, reload } = usePoll<RunsResp>("/api/agent-runs", 20_000);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const runs = data?.runs ?? [];
  const activeId = selectedId ?? runs[0]?.id ?? null;
  const active = runs.find((r) => r.id === activeId) ?? null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Badge variant="accent">Investigation</Badge>
          <h1 className="font-display mt-3 text-2xl font-bold tracking-tight text-fg sm:text-3xl">
            Autonomous investigation timeline
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-fg-muted">
            Every node transition of the agent graph, plus the human approval gate that
            destructive recovery actions must pass through.
          </p>
        </div>
        <Badge variant="outline">launching runs → LangGraph (Phase 4)</Badge>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-4 py-3 text-sm text-danger animate-fade-in"
        >
          {error}
        </p>
      )}

      {!data && !error ? (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <Skeleton className="h-72" />
          <Skeleton className="h-96" />
        </div>
      ) : runs.length === 0 ? (
        <GlassCard className="p-8 text-center">
          <GitBranch className="mx-auto size-8 text-fg-subtle" aria-hidden />
          <p className="mt-3 text-sm font-semibold text-fg">No investigation runs yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-fg-muted">
            Runs appear here as soon as the agent graph executes against an incident.
          </p>
        </GlassCard>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          {/* run list */}
          <GlassCard className="h-fit">
            <GlassCardHeader>
              <GlassCardTitle>Runs</GlassCardTitle>
              <GlassCardDescription>{runs.length} most recent</GlassCardDescription>
            </GlassCardHeader>
            <GlassCardContent className="space-y-1.5">
              {runs.map((r) => {
                const isActive = r.id === activeId;
                return (
                  <button
                    key={r.id}
                    onClick={() => setSelectedId(r.id)}
                    aria-pressed={isActive}
                    className={cn(
                      "relative w-full overflow-hidden rounded-xl border px-3 py-2.5 text-left transition-all duration-300",
                      isActive
                        ? "border-[color-mix(in_srgb,var(--primary)_45%,transparent)] bg-[linear-gradient(120deg,color-mix(in_srgb,var(--primary)_22%,transparent),color-mix(in_srgb,var(--accent)_14%,transparent))] shadow-[0_8px_24px_-16px_var(--glow-violet)]"
                        : "border-border bg-[color-mix(in_srgb,var(--glass-2)_85%,transparent)] hover:border-[color-mix(in_srgb,var(--accent)_40%,transparent)]",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-xs font-semibold text-fg">
                        {r.incident?.identifier ?? "no incident"}
                      </span>
                      <Badge variant="status" value={r.status} />
                    </div>
                    <p className="mt-1 truncate text-[10px] text-fg-subtle">
                      {r.okNodeCount}/{r.nodeCount} nodes · {timeAgo(r.createdAt)}
                    </p>
                    {r.approval?.status === "PENDING" && (
                      <p className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-warning">
                        <ShieldAlert className="size-3" aria-hidden /> approval required
                      </p>
                    )}
                  </button>
                );
              })}
            </GlassCardContent>
          </GlassCard>

          {/* detail */}
          <div className="space-y-4">
            {active ? (
              <RunDetail
                key={active.id}
                runId={active.id}
                onChanged={() => void reload()}
              />
            ) : (
              <Skeleton className="h-96" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- detail */

function RunDetail({
  runId,
  onChanged,
}: {
  runId: string;
  onChanged: () => void;
}) {
  const { data, error, reload } = usePoll<RunDetailResp>(`/api/agent-runs/${runId}`, 15_000);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [decided, setDecided] = useState<string | null>(null);
  const reduce = useReducedMotion();

  async function decide(decision: "APPROVED" | "REJECTED") {
    setSubmitting(true);
    setDecisionError(null);
    try {
      const res = await fetch(`/api/agent-runs/${runId}/decision`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decision, reason: reason.trim() || undefined }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setDecisionError(body?.error?.message ?? `Decision failed (${res.status})`);
        return;
      }
      setDecided(decision);
      setReason("");
      await reload();
      onChanged();
    } catch {
      setDecisionError("Network error — decision not recorded.");
    } finally {
      setSubmitting(false);
    }
  }

  if (error) {
    return (
      <p
        role="alert"
        className="rounded-xl border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-4 py-3 text-sm text-danger"
      >
        {error}
      </p>
    );
  }
  if (!data) return <Skeleton className="h-96" />;

  const { run, approval, incident, canApprove } = data;
  const byNode = new Map(run.executions.map((e) => [e.node, e]));
  const extras = run.executions.filter((e) => !GRAPH_NODES.includes(e.node));
  const orderedNodes = [...GRAPH_NODES, ...extras.map((e) => e.node)];
  const rootCause =
    typeof run.state.rootCause === "string" ? run.state.rootCause : incident?.rootCause;
  const tags =
    incident?.hypotheses && Array.isArray(incident.hypotheses.tags)
      ? incident.hypotheses.tags
      : [];

  return (
    <div className="space-y-4">
      {/* run header */}
      <GlassCard>
        <GlassCardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="status" value={run.status} />
            <span className="font-mono text-sm font-semibold text-fg">{run.graphName}</span>
            {run.llmModel && <Badge variant="outline">{run.llmModel}</Badge>}
            <span className="text-[10px] text-fg-subtle">
              {run.tokensUsed.toLocaleString()} tokens
            </span>
          </div>
          <div className="text-right text-[10px] text-fg-subtle">
            <p>started {timeAgo(run.createdAt)}</p>
            {run.completedAt && <p>finished {timeAgo(run.completedAt)}</p>}
          </div>
        </GlassCardContent>
      </GlassCard>

      {/* incident context */}
      {incident && (
        <GlassCard>
          <GlassCardHeader>
            <GlassCardTitle>Incident context</GlassCardTitle>
          </GlassCardHeader>
          <GlassCardContent className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="severity" value={incident.severity}>
                {incident.identifier}
              </Badge>
              <span className="text-sm font-medium text-fg">{incident.title}</span>
              <Badge variant="status" value={incident.status} />
            </div>
            {rootCause && (
              <p className="rounded-lg border border-border bg-[color-mix(in_srgb,var(--glass-2)_85%,transparent)] px-3 py-2 text-sm text-fg-muted">
                <span className="font-semibold text-fg">Root cause: </span>
                {rootCause}
              </p>
            )}
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => (
                  <Badge key={t} variant="primary">
                    {t}
                  </Badge>
                ))}
              </div>
            )}
            {incident.affectedServices && incident.affectedServices.length > 0 && (
              <p className="text-xs text-fg-subtle">
                affected: {incident.affectedServices.join(", ")}
              </p>
            )}
          </GlassCardContent>
        </GlassCard>
      )}

      {/* approval gate */}
      {approval && (
        <ApprovalGate
          approval={approval}
          canApprove={canApprove}
          reason={reason}
          setReason={setReason}
          submitting={submitting}
          decisionError={decisionError}
          decided={decided}
          onDecide={decide}
        />
      )}

      {/* node timeline */}
      <GlassCard>
        <GlassCardHeader className="flex-row items-center justify-between">
          <div>
            <GlassCardTitle>Node timeline</GlassCardTitle>
            <GlassCardDescription>
              {run.executions.length} of {orderedNodes.length} stages executed
            </GlassCardDescription>
          </div>
          <GitBranch className="size-5 text-primary" aria-hidden />
        </GlassCardHeader>
        <GlassCardContent>
          <ol className="relative space-y-4 border-l border-border pl-5">
            {orderedNodes.map((node) => {
              const exec = byNode.get(node);
              const done = Boolean(exec);
              const tone = exec ? (NODE_STATUS_TONE[exec.status] ?? "bg-fg-subtle") : null;
              return (
                <motion.li
                  key={node}
                  initial={reduce ? false : { opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                  className="relative"
                >
                  <span
                    className={cn(
                      "absolute -left-[27px] top-1.5 size-3 rounded-full ring-4 ring-bg",
                      tone ?? "bg-surface-3",
                      exec?.status === "OK" && "animate-pulse-soft",
                    )}
                    aria-hidden
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <p
                      className={cn(
                        "text-sm font-semibold",
                        done ? "text-fg" : "text-fg-subtle",
                      )}
                    >
                      {prettyNode(node)}
                      {!done && (
                        <span className="ml-2 text-[10px] font-normal uppercase tracking-wide">
                          pending
                        </span>
                      )}
                    </p>
                    <p className="font-mono text-[10px] text-fg-subtle">
                      {exec?.status}
                      {exec?.durationMs != null && ` · ${fmtDuration(exec.durationMs)}`}
                      {exec && exec.retries > 0 && ` · ${exec.retries} retries`}
                    </p>
                  </div>
                  {exec?.output?.summary && (
                    <p className="mt-0.5 text-xs text-fg-muted">{exec.output.summary}</p>
                  )}
                </motion.li>
              );
            })}
          </ol>
        </GlassCardContent>
      </GlassCard>
    </div>
  );
}

/* ------------------------------------------------------------- approval */

function ApprovalGate({
  approval,
  canApprove,
  reason,
  setReason,
  submitting,
  decisionError,
  decided,
  onDecide,
}: {
  approval: Approval;
  canApprove: boolean;
  reason: string;
  setReason: (v: string) => void;
  submitting: boolean;
  decisionError: string | null;
  decided: string | null;
  onDecide: (d: "APPROVED" | "REJECTED") => void;
}) {
  const pending = approval.status === "PENDING";
  const payloadEntries = Object.entries(approval.actionPayload ?? {});

  return (
    <GlassCard
      glow={pending ? "violet" : undefined}
      className={cn(
        pending &&
          "border-[color-mix(in_srgb,var(--warning)_45%,transparent)] shadow-[0_0_40px_-18px_var(--glow-violet)]",
      )}
    >
      <GlassCardHeader className="flex-row items-center justify-between">
        <div>
          <GlassCardTitle className="flex items-center gap-2">
            <ShieldAlert className="size-4 text-warning" aria-hidden />
            Human approval gate
          </GlassCardTitle>
          <GlassCardDescription>
            Destructive recovery never executes without an explicit decision.
          </GlassCardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="severity" value={approval.riskLevel}>
            {approval.riskLevel} RISK
          </Badge>
          <Badge variant="status" value={approval.status} />
        </div>
      </GlassCardHeader>
      <GlassCardContent className="space-y-3">
        <div className="lg-soft rounded-xl px-3 py-2.5">
          <p className="font-mono text-xs font-semibold text-fg">{approval.actionType}</p>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
            {payloadEntries.map(([k, v]) => (
              <p key={k} className="font-mono text-[11px] text-fg-muted">
                <span className="text-fg-subtle">{k}=</span>
                {String(v)}
              </p>
            ))}
          </div>
          <p className="mt-1.5 text-[10px] text-fg-subtle">
            requested by {approval.requestedBy} · {timeAgo(approval.requestedAt)}
          </p>
        </div>

        {pending ? (
          canApprove ? (
            <div className="space-y-2.5">
              <label
                className="block text-xs font-medium text-fg-muted"
                htmlFor="decision-reason"
              >
                Decision reason (optional)
              </label>
              <textarea
                id="decision-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
                rows={2}
                placeholder="e.g. rollback verified in staging, proceed"
                className="w-full rounded-xl border border-border bg-[color-mix(in_srgb,var(--glass-2)_92%,transparent)] px-3.5 py-2 text-sm text-fg shadow-[inset_0_1px_2px_hsl(var(--shadow-depth)/0.2)] placeholder:text-fg-subtle focus:border-accent focus:outline-none focus-visible:shadow-[inset_0_1px_2px_hsl(var(--shadow-depth)/0.14),0_0_0_3px_color-mix(in_srgb,var(--accent)_24%,transparent)]"
              />
              {decisionError && (
                <p role="alert" className="text-xs text-danger">
                  {decisionError}
                </p>
              )}
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => onDecide("APPROVED")}
                  disabled={submitting}
                >
                  <CheckCircle2 /> Approve action
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => onDecide("REJECTED")}
                  disabled={submitting}
                >
                  <XCircle /> Reject
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-fg-subtle">
              Your role cannot decide this gate — ADMIN or OWNER required.
            </p>
          )
        ) : (
          <div className="flex items-center gap-2 text-sm">
            {approval.status === "APPROVED" ? (
              <CheckCircle2 className="size-4 text-success" aria-hidden />
            ) : (
              <XCircle className="size-4 text-danger" aria-hidden />
            )}
            <span className="text-fg">
              {decided ?? approval.status.toLowerCase()}
              {approval.decidedAt && ` · ${timeAgo(approval.decidedAt)}`}
            </span>
            <ChevronRight className="size-3.5 text-fg-subtle" aria-hidden />
            <span className="text-fg-muted">
              run status: {approval.status === "APPROVED" ? "approved" : "rejected"}
            </span>
          </div>
        )}
        {approval.decisionReason && (
          <p className="rounded-lg border border-border bg-[color-mix(in_srgb,var(--glass-2)_85%,transparent)] px-3 py-2 text-xs text-fg-muted">
            <span className="font-semibold text-fg">Reason: </span>
            {approval.decisionReason}
          </p>
        )}
      </GlassCardContent>
    </GlassCard>
  );
}
