"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ArrowUp, Loader2, Sparkles, Trash2, X } from "lucide-react";
import { GlassButton, GlassTextarea, GlassLabel } from "@/components/glass";
import { Badge } from "@/components/ui/badge";
import { usePoll } from "@/components/app/use-poll";
import { cn } from "@/lib/utils";

/**
 * CopilotView — cinematic chat over the incident-intelligence data.
 *
 * Honesty rules: nothing here fabricates a reply. When the AI service is
 * down, the real `error.message` / availability `reason` is rendered, and
 * the composer stays usable so the user can retry.
 */

type Role = "user" | "assistant";
type Msg = { id: string; role: Role; content: string };
type Availability = { available: boolean; reason?: string };

const STORAGE_KEY = "traceforge.copilot.messages.v1";
const MAX_MESSAGE = 4000;
const MAX_HISTORY = 20;

const SUGGESTIONS = [
  "Summarise open incidents",
  "Why is p99 latency spiking?",
  "Draft a postmortem outline",
];

/* ------------------------------------------------------------ markdown-lite */

const INLINE_RE = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\))/g;

/** Only allow safe link schemes — never render javascript: hrefs. */
function safeHref(href: string): string | null {
  if (/^(https?:\/\/|mailto:|\/(?!\/))/i.test(href)) return href;
  return null;
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let i = 0;
  INLINE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = INLINE_RE.exec(text)) !== null) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const token = m[0];
    const key = `${keyPrefix}-${i++}`;
    if (token.startsWith("**")) {
      nodes.push(
        <strong key={key} className="font-semibold text-fg">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="rounded-md bg-[color-mix(in_srgb,var(--fg)_12%,transparent)] px-1.5 py-0.5 font-mono text-[12px] text-fg"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      const href = link ? safeHref(link[2]) : null;
      nodes.push(
        href ? (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noreferrer noopener"
            className="text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
          >
            {link?.[1] ?? token}
          </a>
        ) : (
          <span key={key}>{token}</span>
        ),
      );
    }
    last = m.index + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function renderBlock(text: string, key: string): React.ReactNode {
  const lines = text.split("\n");
  const isList = lines.every((l) => /^\s*[-*]\s+\S/.test(l));
  if (isList) {
    return (
      <ul key={key} className="list-disc space-y-1.5 pl-5 marker:text-primary">
        {lines.map((line, idx) => (
          <li key={idx} className="pl-1">
            {renderInline(line.replace(/^\s*[-*]\s+/, ""), `${key}-${idx}`)}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <p key={key} className="leading-relaxed">
      {lines.map((line, idx) => (
        <span key={idx}>
          {idx > 0 && <br />}
          {renderInline(line, `${key}-${idx}`)}
        </span>
      ))}
    </p>
  );
}

/** Paragraphs, **bold**, `code`, fenced code, bullet lists, [label](href). */
function renderMarkdownLite(src: string): React.ReactNode {
  const out: React.ReactNode[] = [];
  const fence = /```([\w+-]*)\n?([\s\S]*?)```/g;
  let last = 0;
  let key = 0;
  let m: RegExpExecArray | null;

  const pushText = (text: string) => {
    for (const raw of text.split(/\n{2,}/)) {
      const block = raw.trim();
      if (block) out.push(renderBlock(block, `b${key++}`));
    }
  };

  while ((m = fence.exec(src)) !== null) {
    pushText(src.slice(last, m.index));
    out.push(
      <pre
        key={`c${key++}`}
        className="overflow-x-auto rounded-xl border border-border bg-[color-mix(in_srgb,var(--fg)_8%,transparent)] p-3 font-mono text-[12px] text-fg"
      >
        <code>{m[2].replace(/\n$/, "")}</code>
      </pre>,
    );
    last = m.index + m[0].length;
  }

  const rest = src.slice(last);
  const openAt = rest.indexOf("```");
  if (openAt >= 0) {
    pushText(rest.slice(0, openAt));
    out.push(
      <pre
        key={`c${key++}`}
        className="overflow-x-auto rounded-xl border border-border bg-[color-mix(in_srgb,var(--fg)_8%,transparent)] p-3 font-mono text-[12px] text-fg"
      >
        <code>{rest.slice(openAt + 3).replace(/^[a-z+-]*\n?/i, "")}</code>
      </pre>,
    );
  } else {
    pushText(rest);
  }

  return <div className="space-y-3">{out}</div>;
}

/* --------------------------------------------------- follow-up suggestions */

const FOLLOW_UP_RULES: Array<{ test: RegExp; prompt: string }> = [
  { test: /latency|p99|p95|slow|throughput/i, prompt: "Which service is driving the latency regression?" },
  { test: /root cause|caused by|hypothes/i, prompt: "List the competing root-cause hypotheses" },
  { test: /error|exception|failed|status code/i, prompt: "Which services contributed the most errors?" },
  { test: /incident|sev-\d|timeline/i, prompt: "Draft an incident timeline from detection" },
  { test: /postmortem|action item/i, prompt: "Turn this into action items with owners" },
  { test: /deploy|release|change|rollout/i, prompt: "What changed right before the incident?" },
  { test: /metric|telemetry|graph|chart|correlate/i, prompt: "Which metrics should I correlate next?" },
];

const DEFAULT_FOLLOW_UPS = ["Summarise this answer in 3 bullets", "What should I check next?"];

/** Two keyword-derived follow-ups, clearly labelled as suggestions. */
function followUps(reply: string): string[] {
  const picks: string[] = [];
  for (const rule of FOLLOW_UP_RULES) {
    if (picks.length === 2) break;
    if (rule.test.test(reply) && !picks.includes(rule.prompt)) picks.push(rule.prompt);
  }
  for (const prompt of DEFAULT_FOLLOW_UPS) {
    if (picks.length === 2) break;
    if (!picks.includes(prompt)) picks.push(prompt);
  }
  return picks;
}

/* --------------------------------------------------------------- helpers */

function uid(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `m${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

function isMsg(value: unknown): value is Msg {
  if (!value || typeof value !== "object") return false;
  const m = value as Record<string, unknown>;
  return (
    typeof m.id === "string" &&
    (m.role === "user" || m.role === "assistant") &&
    typeof m.content === "string"
  );
}

function loadStored(): Msg[] {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isMsg).slice(-100);
  } catch {
    return [];
  }
}

/* ------------------------------------------------------------------ view */

export function CopilotView() {
  const reduce = useReducedMotion();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [model, setModel] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const listRef = useRef<HTMLOListElement | null>(null);

  const { data: health, error: healthError } = usePoll<Availability>("/api/copilot", 45_000);

  // Hydrate the persisted conversation after mount (SSR renders empty).
  useEffect(() => {
    setMessages(loadStored());
  }, []);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch {
      /* storage unavailable — conversation stays in memory only */
    }
  }, [messages]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const lastAssistant = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "assistant") return messages[i];
    }
    return null;
  }, [messages]);
  const suggestions = useMemo(
    () => (lastAssistant && !busy ? followUps(lastAssistant.content) : []),
    [lastAssistant, busy],
  );

  const unavailable = health ? !health.available : false;
  const reason = health?.reason ?? healthError ?? null;
  const showBanner = (health && !health.available) || (!health && Boolean(healthError));

  const pill = !health
    ? { cls: "bg-surface-3 text-fg-subtle ring-border", text: "checking status" }
    : health.available
      ? { cls: "bg-emerald-500/15 text-emerald-400 ring-emerald-400/30", text: "LLM online" }
      : { cls: "bg-amber-500/15 text-amber-400 ring-amber-400/30", text: "LLM not configured" };

  function grow() {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`;
  }

  function fill(text: string) {
    setDraft(text);
    setError(null);
    requestAnimationFrame(() => {
      taRef.current?.focus();
      grow();
    });
  }

  function clearConversation() {
    abortRef.current?.abort();
    abortRef.current = null;
    setMessages([]);
    setError(null);
    setBusy(false);
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }

  async function send(override?: string) {
    const text = (override ?? draft).trim();
    if (!text || text.length > MAX_MESSAGE || busy) return;

    const controller = new AbortController();
    abortRef.current = controller;
    const next: Msg[] = [...messages, { id: uid(), role: "user", content: text }];
    setMessages(next);
    setDraft("");
    setError(null);
    setBusy(true);

    const history = next
      .slice(0, -1)
      .slice(-MAX_HISTORY)
      .map((m) => ({ role: m.role, content: m.content }));
    const assistantId = uid();

    try {
      const res = await fetch("/api/copilot", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: text, history }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(body?.error?.message ?? `Copilot request failed (${res.status}).`);
        return;
      }

      const contentType = res.headers.get("content-type") ?? "";

      // 1) buffered JSON response — the default for this endpoint
      if (contentType.includes("json")) {
        const body = (await res.json()) as { reply?: unknown; model?: unknown };
        const reply = typeof body.reply === "string" ? body.reply : "";
        if (!reply) {
          setError("AI service returned a response without any reply text.");
          return;
        }
        if (typeof body.model === "string" && body.model) setModel(body.model);
        setMessages((prev) => [...prev, { id: assistantId, role: "assistant", content: reply }]);
        return;
      }

      // 2) streamed body — SSE or plain text chunks
      setMessages((prev) => [...prev, { id: assistantId, role: "assistant", content: "" }]);
      const append = (chunk: string) => {
        if (!chunk) return;
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + chunk } : m)),
        );
      };

      const reader = res.body?.getReader();
      if (!reader) {
        setError("The AI service returned an unreadable response body.");
        return;
      }

      const decoder = new TextDecoder();
      const isEventStream = contentType.includes("event-stream");
      let buffer = "";
      let acc = "";

      const handleSseLine = (line: string) => {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) return;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === "[DONE]") return;
        let chunk = payload;
        try {
          const parsed: unknown = JSON.parse(payload);
          if (parsed && typeof parsed === "object") {
            const j = parsed as {
              choices?: Array<{ delta?: { content?: unknown }; message?: { content?: unknown } }>;
              reply?: unknown;
              content?: unknown;
            };
            const candidate =
              j.choices?.[0]?.delta?.content ??
              j.choices?.[0]?.message?.content ??
              j.reply ??
              j.content;
            if (typeof candidate === "string") chunk = candidate;
          }
        } catch {
          /* plain-text SSE payload */
        }
        if (chunk) {
          acc += chunk;
          append(chunk);
        }
      };

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        if (isEventStream) {
          buffer += chunk;
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? "";
          for (const line of lines) handleSseLine(line);
        } else {
          acc += chunk;
          append(chunk);
        }
      }

      if (isEventStream && buffer) handleSseLine(buffer);

      // Some servers return JSON without a JSON content-type.
      if (acc.trimStart().startsWith("{")) {
        try {
          const parsed: unknown = JSON.parse(acc);
          if (parsed && typeof parsed === "object") {
            const reply = (parsed as { reply?: unknown }).reply;
            if (typeof reply === "string" && reply) {
              acc = reply;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, content: reply } : m)),
              );
            }
          }
        } catch {
          /* not JSON after all — keep the raw text */
        }
      }

      if (!acc.trim()) {
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));
        setError("AI service returned an empty reply.");
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(
        err instanceof Error && err.message
          ? `Could not reach the copilot: ${err.message}`
          : "Network error — the copilot did not respond.",
      );
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 animate-fade-in">
      {/* ---------------------------------------------------------- header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="font-display text-2xl font-bold tracking-tight text-fg">
            Context-aware Copilot
          </h1>
          <Badge
            className={cn(pill.cls, "max-w-[16rem] whitespace-nowrap")}
            title={model ?? undefined}
          >
            {health && health.available ? (
              <span className="size-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden />
            ) : null}
            <span className="min-w-0 truncate">
              {model ? `${pill.text} · ${model}` : pill.text}
            </span>
          </Badge>
        </div>
        <GlassButton
          variant="secondary"
          size="sm"
          onClick={clearConversation}
          disabled={messages.length === 0 && !busy}
          aria-label="Clear conversation"
        >
          <Trash2 aria-hidden />
          Clear conversation
        </GlassButton>
      </header>

      <p className="max-w-2xl text-sm text-fg-muted">
        Ask anything about your incidents in plain language — grounded in telemetry, runbooks and
        past postmortems.
      </p>

      {/* ------------------------------------------------ availability banner */}
      {showBanner && (
        <div
          role="status"
          className="lg relative overflow-hidden rounded-[22px] px-4 py-3.5"
        >
          <div className="relative z-[1] flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-fg">
                {unavailable ? "LLM not configured" : "Copilot status unavailable"}
              </p>
              <p className="mt-0.5 break-words text-sm text-fg-muted">
                {reason ?? "The AI service did not report its status."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------ transcript */}
      <div className="flex min-h-0 flex-col">
        {messages.length === 0 ? (
          <div className="lg flex flex-col items-center justify-center rounded-[26px] px-5 py-10 text-center">
            <div className="relative z-[1] flex flex-col items-center">
              <span
                className="flex size-12 items-center justify-center rounded-2xl lg-soft text-primary"
                aria-hidden
              >
                <Sparkles className="size-5" />
              </span>
              <h2 className="mt-4 font-display text-lg font-bold text-fg">
                Ask TraceForge Copilot
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-fg-muted">
                Grounded in your incidents, telemetry and knowledge base. It answers honestly and
                says so when it does not know.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <GlassButton key={s} variant="secondary" size="sm" onClick={() => fill(s)}>
                    {s}
                  </GlassButton>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <ol
            ref={listRef}
            aria-live="polite"
            aria-label="Conversation transcript"
            className="max-h-[58vh] min-h-40 space-y-4 overflow-y-auto overscroll-contain px-1 py-1"
          >
            {messages.map((m) => (
              <motion.li
                key={m.id}
                initial={reduce ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 32, mass: 0.7 }}
                className={cn("flex w-full", m.role === "user" ? "justify-end" : "justify-start")}
              >
                {m.role === "user" ? (
                  <div className="max-w-[88%] rounded-[20px] rounded-br-md border border-[color-mix(in_srgb,var(--primary)_45%,transparent)] bg-[color-mix(in_srgb,var(--primary)_22%,transparent)] px-4 py-2.5 shadow-[0_10px_26px_-20px_var(--glow-violet)] sm:max-w-[72%]">
                    <p className="break-words whitespace-pre-wrap text-sm leading-relaxed text-fg">
                      {m.content}
                    </p>
                  </div>
                ) : (
                  <div className="flex min-w-0 items-start gap-2">
                    <span
                      className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-lg border border-border bg-[color-mix(in_srgb,var(--glass-2)_90%,transparent)] text-primary"
                      aria-hidden
                    >
                      <Sparkles className="size-3.5" />
                    </span>
                    <div className="min-w-0 max-w-[92%] rounded-[20px] rounded-bl-md border border-border bg-[color-mix(in_srgb,var(--glass-2)_88%,transparent)] px-4 py-3 shadow-[0_10px_26px_-22px_hsl(var(--shadow-depth)/0.9)] sm:max-w-[76%]">
                      <span className="sr-only">TraceForge Copilot: </span>
                      <div className="break-words text-sm text-fg-muted">
                        {renderMarkdownLite(m.content)}
                      </div>
                    </div>
                  </div>
                )}
              </motion.li>
            ))}

            {busy && (
              <motion.li
                initial={reduce ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 32, mass: 0.7 }}
                className="flex w-full justify-start"
              >
                <div className="flex items-start gap-2">
                  <span
                    className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-lg border border-border bg-[color-mix(in_srgb,var(--glass-2)_90%,transparent)] text-primary"
                    aria-hidden
                  >
                    <Sparkles className="size-3.5" />
                  </span>
                  <div className="lg-soft flex items-center gap-3 rounded-[20px] rounded-bl-md px-4 py-3">
                    <span className="flex flex-col gap-1.5" aria-hidden>
                      <span className="skeleton block h-2.5 w-28 rounded-full" />
                      <span className="skeleton block h-2.5 w-16 rounded-full" />
                    </span>
                    <span role="status" className="text-sm text-fg-subtle">
                      Thinking…
                    </span>
                  </div>
                </div>
              </motion.li>
            )}
          </ol>
        )}

        {/* ------------------------------------------- suggested follow-ups */}
        {suggestions.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">
              Suggested
            </span>
            {suggestions.map((s) => (
              <GlassButton
                key={s}
                variant="accent"
                size="sm"
                onClick={() => fill(s)}
                className="max-w-full whitespace-normal text-left"
              >
                {s}
              </GlassButton>
            ))}
          </div>
        )}
      </div>

      {/* ----------------------------------------------------------- errors */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] px-3.5 py-3"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
          <p className="min-w-0 flex-1 break-words text-sm text-danger">{error}</p>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="shrink-0 rounded-lg p-1 text-danger transition-colors hover:bg-[color-mix(in_srgb,var(--danger)_16%,transparent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}

      {/* --------------------------------------------------------- composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="lg relative rounded-[22px] p-3"
      >
        <div className="relative z-[1] flex flex-col gap-2">
          <GlassLabel htmlFor="copilot-message" className="sr-only">
            Message TraceForge Copilot
          </GlassLabel>
          <div className="flex items-end gap-2">
            <GlassTextarea
              id="copilot-message"
              ref={taRef}
              value={draft}
              rows={1}
              maxLength={MAX_MESSAGE}
              placeholder="Ask about an incident, a metric or a runbook…"
              aria-describedby="copilot-message-count"
              onChange={(e) => {
                setDraft(e.target.value);
                grow();
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              className="max-h-40 min-h-11 flex-1 resize-none overflow-y-auto"
            />
            <GlassButton
              type="submit"
              size="icon"
              disabled={busy || !draft.trim() || draft.length > MAX_MESSAGE}
              aria-label={busy ? "Waiting for the copilot reply" : "Send message"}
            >
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <ArrowUp aria-hidden />}
            </GlassButton>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span id="copilot-message-count" className="tabular text-[11px] text-fg-subtle">
              {draft.length}/{MAX_MESSAGE}
            </span>
            <span className="text-[11px] text-fg-subtle">
              Enter to send · Shift+Enter for a new line
            </span>
          </div>
        </div>
      </form>
    </div>
  );
}
