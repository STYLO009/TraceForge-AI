import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authErrorResponse, getWorkspaceContext } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/reports — generated incident reports (metadata only). */
export async function GET(req: Request) {
  try {
    const ctx = await getWorkspaceContext(req);
    const reports = await prisma.report.findMany({
      where: { workspaceId: ctx.workspaceId },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        incident: { select: { id: true, identifier: true, title: true, severity: true } },
        run: { select: { id: true, status: true } },
      },
    });

    return NextResponse.json({
      reports: reports.map((r) => ({
        id: r.id,
        kind: r.kind,
        title: r.title,
        status: r.status,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        excerpt: r.contentMd.slice(0, 220),
        length: r.contentMd.length,
        incident: r.incident,
        run: r.run,
      })),
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json(
        { error: { code: "internal_error", message: "Could not load reports." } },
        { status: 500 },
      )
    );
  }
}
