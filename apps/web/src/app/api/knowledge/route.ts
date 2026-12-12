import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authErrorResponse, getWorkspaceContext } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/knowledge — knowledge base documents (embedding status included). */
export async function GET(req: Request) {
  try {
    const ctx = await getWorkspaceContext(req);
    const docs = await prisma.knowledgeDoc.findMany({
      where: { workspaceId: ctx.workspaceId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        kind: true,
        source: true,
        status: true,
        chunkCount: true,
        qdrantCollection: true,
        simulated: true,
        createdAt: true,
        content: false,
      },
    });

    const byKind = docs.reduce<Record<string, number>>((acc, d) => {
      acc[d.kind] = (acc[d.kind] ?? 0) + 1;
      return acc;
    }, {});

    return NextResponse.json({ docs, byKind });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json(
        { error: { code: "internal_error", message: "Could not load knowledge base." } },
        { status: 500 },
      )
    );
  }
}
