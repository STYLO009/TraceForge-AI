import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { formatZodError, forgotSchema } from "@/lib/validation";
import { sendEmail } from "@/lib/email";
import { logAudit } from "@/lib/audit";

export const runtime = "nodejs";

/**
 * POST /api/auth/forgot — start password reset.
 * Always returns ok (no account enumeration). When no SMTP is configured
 * and NODE_ENV !== production, the reset link is returned for local testing.
 */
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

  const parsed = forgotSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 422 });
  }

  const { email } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });

  const response = {
    ok: true,
    message: "If that email exists, a reset link is on its way.",
  };

  if (!user || !user.isActive) {
    // Identical response for unknown accounts (prevents enumeration).
    return NextResponse.json(response);
  }

  const token = randomBytes(32).toString("hex");
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      token,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
    },
  });

  const resetUrl = `${process.env.APP_URL ?? "http://localhost:3001"}/reset-password?token=${token}`;
  const mail = await sendEmail({
    to: email,
    subject: "Reset your TraceForge AI password",
    text: `We received a password reset request.\n\nReset your password:\n${resetUrl}\n\nThis link expires in 1 hour. If you did not request this, ignore this email.`,
  });

  await logAudit({
    userId: user.id,
    action: "auth.password_reset_requested",
    entity: "user",
    entityId: user.id,
    ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
  });

  return NextResponse.json({
    ...response,
    ...(mail.devLink ? { devResetUrl: mail.devLink, devTransport: true } : {}),
  });
}
