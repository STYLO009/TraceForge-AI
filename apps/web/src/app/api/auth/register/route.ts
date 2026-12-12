import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { formatZodError, registerSchema } from "@/lib/validation";
import { sendEmail } from "@/lib/email";
import { logAudit } from "@/lib/audit";

export const runtime = "nodejs";

/**
 * POST /api/auth/register — email/password signup.
 * Creates user + personal workspace (OWNER) + email verification token.
 * Rate limited per IP.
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

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    const err = formatZodError(parsed.error);
    return NextResponse.json({ error: err }, { status: 422 });
  }

  const { name, email, password, workspaceName } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json(
      {
        error: {
          code: "email_taken",
          message: "An account with this email already exists.",
        },
      },
      { status: 409 },
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const verificationToken = randomBytes(32).toString("hex");
  const verifyExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const slugBase =
    (workspaceName ?? name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "workspace";

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: { name, email, passwordHash },
    });

    await tx.verificationToken.create({
      data: { identifier: email, token: verificationToken, expires: verifyExpires },
    });

    // Personal workspace with OWNER role (workspace-level data isolation).
    let slug = `${slugBase}-${Date.now().toString(36)}`;
    try {
      await tx.workspace.create({
        data: {
          name: workspaceName ?? `${name.split(" ")[0]}'s workspace`,
          slug,
          memberships: { create: { userId: created.id, role: "OWNER" } },
        },
      });
    } catch {
      slug = `${slugBase}-${randomBytes(3).toString("hex")}`;
      await tx.workspace.create({
        data: {
          name: workspaceName ?? `${name.split(" ")[0]}'s workspace`,
          slug,
          memberships: { create: { userId: created.id, role: "OWNER" } },
        },
      });
    }

    return created;
  });

  const verifyUrl = `${process.env.APP_URL ?? "http://localhost:3001"}/verify-email?token=${verificationToken}`;
  const mail = await sendEmail({
    to: email,
    subject: "Verify your TraceForge AI email",
    text: `Welcome to TraceForge AI.\n\nVerify your email to activate your workspace:\n${verifyUrl}\n\nThis link expires in 24 hours.`,
  });

  await logAudit({
    userId: user.id,
    action: "auth.register",
    entity: "user",
    entityId: user.id,
    meta: { email },
    ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
  });

  return NextResponse.json(
    {
      ok: true,
      message: "Account created. Check your email to verify.",
      // Dev-only convenience when no SMTP is configured:
      ...(mail.devLink ? { devVerificationUrl: mail.devLink, devTransport: true } : {}),
    },
    { status: 201 },
  );
}
