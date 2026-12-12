"use client";

import { FileText, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { usePoll } from "@/components/app/use-poll";
import { cn, timeAgo } from "@/lib/utils";

type Report = {
  id: string;
  kind: string;
  title: string;
  status: string;
  createdAt: string;
  excerpt: string;
  length: number;
  incident: { identifier: string; title: string; severity: string } | null;
  run: { status: string } | null;
};

const STATUS_CLS: Record<string, string> = {
  FINAL: "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-success ring-[color-mix(in_srgb,var(--success)_30%,transparent)]",
  REVIEW: "bg-[color-mix(in_srgb,var(--warning)_15%,transparent)] text-warning ring-[color-mix(in_srgb,var(--warning)_30%,transparent)]",
  DRAFT: "bg-[color-mix(in_srgb,var(--fg-subtle)_15%,transparent)] text-fg-subtle ring-[color-mix(in_srgb,var(--fg-subtle)_30%,transparent)]",
};

export function ReportsView() {
  const { data, error } = usePoll<{ reports: Report[] }>("/api/reports", 45_000);

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <Badge variant="outline">Postmortems & summaries</Badge>
        <h1 className="font-display mt-3 text-2xl font-bold tracking-tight text-fg sm:text-3xl">Reports</h1>
        <p className="mt-1 text-sm text-fg-muted">
          AI-generated postmortems and incident summaries — grounded in agent evidence and RAG
          citations.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {!data ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      ) : data.reports.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 py-16 text-center">
          <Sparkles className="size-9 text-fg-subtle" />
          <p className="font-display font-semibold text-fg">No reports yet</p>
          <p className="text-sm text-fg-muted">
            Reports are written by the agent pipeline after an investigation completes.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.reports.map((r) => (
            <Card key={r.id} className="flex flex-col p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_-28px_var(--glow-violet)]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
                    <FileText className="size-4" />
                  </span>
                  <Badge variant="outline">{r.kind}</Badge>
                  {r.incident && <Badge variant="severity" value={r.incident.severity} />}
                </div>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset",
                    STATUS_CLS[r.status] ?? STATUS_CLS.DRAFT,
                  )}
                >
                  {r.status}
                </span>
              </div>

              <h3 className="font-display mt-3 text-sm font-semibold text-fg">{r.title}</h3>
              <p className="mt-1.5 line-clamp-3 flex-1 whitespace-pre-line text-xs leading-relaxed text-fg-muted">
                {r.excerpt}
              </p>

              <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-[11px] text-fg-subtle">
                <span>
                  {r.incident?.identifier ?? "—"} · {timeAgo(r.createdAt)}
                </span>
                <span className="font-mono">{r.length} chars</span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
