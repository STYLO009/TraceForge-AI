"use client";

import { BookOpen, Database, FileText, Loader2, ScrollText, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { usePoll } from "@/components/app/use-poll";
import { cn, timeAgo } from "@/lib/utils";

type Doc = {
  id: string;
  title: string;
  kind: string;
  source: string | null;
  status: string;
  chunkCount: number;
  qdrantCollection: string | null;
  createdAt: string;
};

const KIND_META: Record<string, { icon: React.ReactNode; cls: string }> = {
  RUNBOOK: { icon: <ScrollText className="size-4" />, cls: "bg-primary-soft text-primary" },
  POSTMORTEM: { icon: <FileText className="size-4" />, cls: "bg-accent-soft text-accent" },
  GUIDE: { icon: <BookOpen className="size-4" />, cls: "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-success" },
  LOG: { icon: <Database className="size-4" />, cls: "bg-[color-mix(in_srgb,var(--warning)_15%,transparent)] text-warning" },
  DOC: { icon: <FileText className="size-4" />, cls: "bg-[color-mix(in_srgb,var(--fg-subtle)_15%,transparent)] text-fg-subtle" },
};

export function KnowledgeView() {
  const { data, error } = usePoll<{ docs: Doc[]; byKind: Record<string, number> }>(
    "/api/knowledge",
    30_000,
  );

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge variant="accent">RAG knowledge</Badge>
          <h1 className="font-display mt-3 text-2xl font-bold tracking-tight text-fg sm:text-3xl">
            Knowledge base
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            Runbooks, postmortems and guides — hybrid-retrieved with citations during
            investigations.
          </p>
        </div>
        <Button size="sm" disabled title="Ingestion API arrives in Phase 4 (RAG)">
          <Upload />
          Ingest document
        </Button>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {Object.entries(KIND_META).slice(0, 3).map(([kind, meta]) => (
          <Card key={kind} className="p-4 transition-transform duration-300 hover:-translate-y-0.5">
            <div className="flex items-center gap-3">
              <span className={cn("flex size-9 items-center justify-center rounded-lg", meta.cls)}>
                {meta.icon}
              </span>
              <div>
                <p className="font-mono text-xl font-bold text-fg">
                  {data?.byKind[kind] ?? "—"}
                </p>
                <p className="text-xs text-fg-muted">{kind.toLowerCase()}s</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Documents</CardTitle>
          <CardDescription>
            Embeddings are built by the RAG pipeline (sentence-transformers → Qdrant)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!data ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {data.docs.map((doc) => {
                const meta = KIND_META[doc.kind] ?? KIND_META.DOC!;
                return (
                  <li key={doc.id} className="flex flex-wrap items-center gap-3 py-3.5">
                    <span className={cn("flex size-9 items-center justify-center rounded-lg", meta.cls)}>
                      {meta.icon}
                    </span>
                    <div className="min-w-52 flex-1">
                      <p className="truncate text-sm font-medium text-fg">{doc.title}</p>
                      <p className="text-xs text-fg-subtle">
                        {doc.source ?? "manual"} · added {timeAgo(doc.createdAt)}
                      </p>
                    </div>
                    <Badge variant={doc.status === "READY" ? "primary" : "outline"}>
                      {doc.status === "READY" ? (
                        `${doc.chunkCount} chunks`
                      ) : (
                        <span className="flex items-center gap-1">
                          <Loader2 className="size-3 animate-spin" /> indexing
                        </span>
                      )}
                    </Badge>
                    <Badge variant="status" value="CLOSED">
                      {doc.kind}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
