import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authErrorResponse, getWorkspaceContext } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/services — service topology for the digital twin + dashboard. */
export async function GET(req: Request) {
  try {
    const ctx = await getWorkspaceContext(req);
    const services = await prisma.service.findMany({
      where: { workspaceId: ctx.workspaceId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        kind: true,
        tier: true,
        status: true,
        position: true,
        meta: true,
      },
    });

    const openIncidents = await prisma.incident.findMany({
      where: {
        workspaceId: ctx.workspaceId,
        status: { in: ["OPEN", "INVESTIGATING", "AWAITING_APPROVAL", "MONITORING"] },
      },
      select: { id: true, severity: true, serviceId: true, title: true, status: true },
    });

    return NextResponse.json({
      services: services.map((s) => ({
        ...s,
        incidentCount: openIncidents.filter((i) => i.serviceId === s.id).length,
      })),
      openIncidents: openIncidents.length,
      workspaceId: ctx.workspaceId,
    });
  } catch (err) {
    return (
      authErrorResponse(err) ??
      NextResponse.json(
        { error: { code: "internal_error", message: "Could not load services." } },
        { status: 500 },
      )
    );
  }
}
