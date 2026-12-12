import { z } from "zod";

/** Request payload validation for auth + workspace routes. */

export const emailSchema = z.string().trim().toLowerCase().email().max(255);

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password is too long.")
  .regex(/[a-z]/, "Include a lowercase letter.")
  .regex(/[A-Z]/, "Include an uppercase letter.")
  .regex(/[0-9]/, "Include a number.");

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: emailSchema,
  password: passwordSchema,
  workspaceName: z.string().trim().min(2).max(80).optional(),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export const forgotSchema = z.object({ email: emailSchema });

export const resetSchema = z.object({
  token: z.string().min(16).max(256),
  password: passwordSchema,
});

export const verifySchema = z.object({ token: z.string().min(16).max(256) });

export const workspaceCreateSchema = z.object({
  name: z.string().trim().min(2).max(80),
});

export const inviteSchema = z.object({
  email: emailSchema,
  role: z.enum(["ADMIN", "MEMBER", "VIEWER"]),
});

/** Human approval-gate decision on an agent run (destructive recovery). */
export const decisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reason: z.string().trim().max(500).optional(),
});

/** AI proxy payloads (kept light — the AI service validates deeply). */
export const aiProxyQuerySchema = z.object({
  incidentId: z.string().uuid().optional(),
  workspaceId: z.string().uuid().optional(),
});

export function formatZodError(error: z.ZodError): {
  code: string;
  message: string;
  details: Array<{ path: string; message: string }>;
} {
  return {
    code: "validation_error",
    message: error.issues[0]?.message ?? "Invalid payload.",
    details: error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
  };
}
