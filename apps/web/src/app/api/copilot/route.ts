import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { clientIp, enforceRateLimit } from "@/lib/rate-limit";
import { formatZodError } from "@/lib/validation";
import { authErrorResponse, getWorkspaceContext } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Copilot BFF — proxies chat to the AI service (OpenAI-compatible /chat)
 * and reports its availability via GET.
 *
 * Honesty rules: never fabricate a reply. Unreachable or misbehaving upstream
 * surfaces as 502/503 carrying the real upstream reason. Secrets
 * (AI_SERVICE_TOKEN) are never logged or echoed.
 */

const HEALTH_TIMEOUT_MS = 2_500;
const CHAT_TIMEOUT_MS = 60_000;

function aiBaseUrl(): string {
  return (process.env.AI_BASE_URL ?? "http://localhost:8000").replace(/\/+$/, "");
}

function errorResponse(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

/** Extract a human-readable reason from an upstream error body, if any. */
async function upstreamReason(res: Response): Promise<string | null> {
  const text = await res.text().catch(() => "");
  if (!text) return null;
  try {
    const body = JSON.parse(text) as Record<string, unknown>;
    const detail = body.detail ?? body.message ?? body.error;
    if (typeof detail === "string") return detail;
    if (detail && typeof detail === "object") {
      const d = detail as Record<string, unknown>;
      if (typeof d.message === "string") return d.message;
    }
  } catch {
    // not JSON — fall through to the raw body (truncated)
  }
  return text.slice(0, 300);
}

const chatBodySchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Message cannot be empty.")
    .max(4000, "Message must be 4000 characters or fewer."),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(4000),
      }),
    )
    .max(20, "History is limited to 20 messages.")
    .optional(),
  incidentId: z.string().min(1).max(64).optional(),
});

const SYSTEM_PROMPT = [
  "You are TraceForge Copilot, the in-product assistant for TraceForge AI,",
  "an explainable incident-intelligence platform for on-call engineers.",
  "You help summarise incidents, interpret telemetry, reason about root",
  "causes, and draft postmortem outlines.",
  "Rules: be concise and concrete; never invent data — when the provided",
  "context or your knowledge is insufficient, say so plainly; reference",
  "incident identifiers exactly as given; use light markdown (paragraphs,",
  "bullet lists, `inline code`, fenced code blocks).",
].join(" ");

/** Ground the answer in a real incident row (workspace-scoped). */
async function buildIncidentContext(incidentId: string, workspaceId: string) {
  const incident = await prisma.incident.findFirst({
    where: { id: incidentId, workspaceId },
    include: {
      service: { select: { name: true, kind: true } },
      agentRuns: {
        select: { status: true, currentNode: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 3,
      },
    },
  });
  if (!incident) return null;

  const lines = [
    "## Incident context (from the TraceForge database)",
    `- Identifier: ${incident.identifier}`,
    `- Title: ${incident.title}`,
    `- Severity: ${incident.severity} · Status: ${incident.status}`,
    `- Service: ${incident.service ? `${incident.service.name} (${incident.service.kind})` : "n/a"}`,
    `- Affected services: ${incident.affectedServices.join(", ") || "n/a"}`,
    `- Detected: ${incident.detectedAt?.toISOString() ?? "unknown"}`,
    incident.rootCause ? `- Root cause: ${incident.rootCause}` : "- Root cause: not determined yet",
    incident.description ? `- Description: ${incident.description}` : null,
    `- Recent agent runs: ${
      incident.agentRuns.length
        ? incident.agentRuns
            .map((r) => `${r.status}${r.currentNode ? ` @ ${r.currentNode}` : ""}`)
            .join(" · ")
        : "none"
    }`,
  ].filter(Boolean) as string[];

  return lines.join("\n");
}

/**
 * GET /api/copilot — availability probe for the UI banner.
 * Pings ${AI_BASE_URL}/health with a short timeout.
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return errorResponse(401, "unauthenticated", "Sign in required.");
    }

    const base = aiBaseUrl();
    let res: Response;
    try {
      res = await fetch(`${base}/health`, {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      return NextResponse.json({
        available: false,
        reason: `AI service unreachable at ${base}/health (${reason}). Start the AI service or set AI_BASE_URL.`,
      });
    }

    if (!res.ok) {
      return NextResponse.json({
        available: false,
        reason: `AI service at ${base}/health responded ${res.status}. Start the AI service or set AI_BASE_URL.`,
      });
    }

    const body = (await res.json().catch(() => null)) as {
      status?: string;
      checks?: { llm?: string | null };
    } | null;

    if (body?.status && body.status !== "ok") {
      return NextResponse.json({
        available: false,
        reason: `AI service reports status "${body.status}".`,
      });
    }
    if (body?.checks?.llm === "down") {
      return NextResponse.json({
        available: false,
        reason:
          "AI service is running but its LLM backend is unreachable — configure the model provider (LLM_BASE_URL / API key) or start the local model server.",
      });
    }

    return NextResponse.json({ available: true });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      errorResponse(500, "internal_error", "Could not determine copilot availability.")
    );
  }
}

/**
 * POST /api/copilot — chat completion proxy.
 * Body: { message, history?, incidentId? }
 */
export async function POST(req: Request) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return errorResponse(401, "unauthenticated", "Sign in required.");
    }

    // Per-user and per-IP buckets (both must allow the request).
    const userLimited = enforceRateLimit(req, "ai", `user:${userId}`);
    if (userLimited) {
      return NextResponse.json(userLimited.json, {
        status: userLimited.status,
        headers: userLimited.headers,
      });
    }
    const ipLimited = enforceRateLimit(req, "ai", `ip:${clientIp(req)}`);
    if (ipLimited) {
      return NextResponse.json(ipLimited.json, {
        status: ipLimited.status,
        headers: ipLimited.headers,
      });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return errorResponse(400, "invalid_json", "Request body must be JSON.");
    }

    const parsed = chatBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 422 });
    }
    const { message, history, incidentId } = parsed.data;

    // Optional incident grounding — workspace-scoped, never trusted blindly.
    let contextBlock: string | null = null;
    if (incidentId) {
      const ctx = await getWorkspaceContext(req);
      contextBlock = await buildIncidentContext(incidentId, ctx.workspaceId);
      if (!contextBlock) {
        return errorResponse(404, "incident_not_found", "Incident not found in this workspace.");
      }
    }

    const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
      { role: "system", content: SYSTEM_PROMPT },
    ];
    if (contextBlock) messages.push({ role: "system", content: contextBlock });
    for (const m of history ?? []) messages.push({ role: m.role, content: m.content });
    messages.push({ role: "user", content: message });

    const base = aiBaseUrl();
    const token = process.env.AI_SERVICE_TOKEN;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);

    let upstream: Response;
    try {
      upstream = await fetch(`${base}/api/v1/chat`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ model: "local", messages, stream: false }),
        cache: "no-store",
        signal: controller.signal,
      });
    } catch (err) {
      const reason =
        err instanceof Error
          ? err.name === "AbortError"
            ? `timed out after ${CHAT_TIMEOUT_MS / 1000}s`
            : err.message
          : String(err);
      return errorResponse(
        503,
        "ai_unavailable",
        `AI service unreachable at ${base}/api/v1/chat (${reason}). Start the AI service or set AI_BASE_URL.`,
      );
    } finally {
      clearTimeout(timer);
    }

    if (!upstream.ok) {
      const reason = await upstreamReason(upstream);
      return errorResponse(
        502,
        "ai_upstream_error",
        `AI service error (${upstream.status})${reason ? `: ${reason}` : "."}`,
      );
    }

    const data = (await upstream.json().catch(() => null)) as {
      reply?: unknown;
      model?: unknown;
      provider?: unknown;
      choices?: Array<{ message?: { content?: unknown } }>;
    } | null;

    const reply =
      (typeof data?.reply === "string" && data.reply) ||
      (typeof data?.choices?.[0]?.message?.content === "string" &&
        data.choices[0].message.content) ||
      null;

    if (!reply) {
      return errorResponse(
        502,
        "ai_bad_response",
        "AI service returned a response without any reply text.",
      );
    }

    return NextResponse.json({
      reply,
      model: typeof data?.model === "string" ? data.model : null,
      provider: typeof data?.provider === "string" ? data.provider : null,
      incidentId: incidentId ?? null,
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      errorResponse(500, "internal_error", "Could not reach the copilot service.")
    );
  }
}
