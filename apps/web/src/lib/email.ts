/**
 * Email delivery for verification + password reset.
 *
 * - Production: SMTP via nodemailer when EMAIL_SERVER_URL is configured.
 * - Development: the link is logged to the server console and, when
 *   NODE_ENV !== "production", returned in the API response so flows are
 *   testable without an SMTP server (clearly flagged as dev-only).
 */

export type EmailPayload = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

export type SendResult = {
  delivered: boolean;
  transport: "smtp" | "console";
  devLink?: string;
};

function extractLink(text: string): string | undefined {
  const match = text.match(/https?:\/\/\S+/);
  return match?.[0];
}

export async function sendEmail(payload: EmailPayload): Promise<SendResult> {
  const smtpUrl = process.env.EMAIL_SERVER_URL;

  if (smtpUrl) {
    try {
      // Dynamic import: nodemailer is optional (console transport in dev).
      const nodemailer = await import("nodemailer");
      const transport = nodemailer.createTransport(smtpUrl, {
        auth: process.env.EMAIL_SERVER_USER
          ? { user: process.env.EMAIL_SERVER_USER, pass: process.env.EMAIL_SERVER_PASSWORD }
          : undefined,
      });
      await transport.sendMail({
        from: process.env.EMAIL_FROM ?? "TraceForge AI <no-reply@traceforge.local>",
        to: payload.to,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
      });
      return { delivered: true, transport: "smtp" };
    } catch (err) {
      console.error("[email] SMTP delivery failed, falling back to console:", err);
    }
  }

  console.info(
    `[email:dev] to=${payload.to} subject=${payload.subject}\n${payload.text}`,
  );
  const result: SendResult = { delivered: true, transport: "console" };
  if (process.env.NODE_ENV !== "production") {
    const link = extractLink(payload.text);
    if (link) result.devLink = link;
  }
  return result;
}
