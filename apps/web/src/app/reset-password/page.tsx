import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/reset-form";

export const metadata: Metadata = { title: "Set new password" };

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Your reset link is single-use and expires in 1 hour."
      footer={
        <>
          Trouble?{" "}
          <Link href="/forgot-password" className="font-semibold text-primary hover:underline">
            Request another link
          </Link>
        </>
      }
    >
      <ResetPasswordForm />
    </AuthShell>
  );
}
