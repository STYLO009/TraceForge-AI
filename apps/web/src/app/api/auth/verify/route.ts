import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { formatZodError, verifySchema } from "@/lib/validation";
import { logAudit } from "@/lib/audit";

export const runtime = "nodejs";

/** POST /api/auth/verify — confirm email with a one-time token. */
export async function POST(req: Request) {
  const limited = enforceRateLimit(req, "auth");
  if (limited) {
    return NextResponse.json(limited.json, { status: limited.status, headers: limited.headers });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { code: "invalid_json", message: "Request body must be JSON." } },
      { status: 400 },
    );
  }

  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 422 });
  }

  const record = await prisma.verificationToken.findFirst({
    where: { token: parsed.data.token },
  });

  if (!record || record.expires < new Date()) {
    if (record) {
      await prisma.verificationToken.delete({
        where: { identifier_token: { identifier: record.identifier, token: record.token } },
      });
    }
    return NextResponse.json(
      {
        error: {
          code: "invalid_token",
          message: "This verification link is invalid or has expired.",
        },
      },
      { status: 400 },
    );
  }

  const user = await prisma.user.update({
    where: { email: record.identifier },
    data: { emailVerified: new Date() },
  });
  await prisma.verificationToken.delete({
    where: { identifier_token: { identifier: record.identifier, token: record.token } },
  });

  await logAudit({
    userId: user.id,
    action: "auth.email_verified",
    entity: "user",
    entityId: user.id,
  });

  return NextResponse.json({ ok: true, message: "Email verified. You can sign in now." });
}
