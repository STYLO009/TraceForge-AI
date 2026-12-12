import type { Metadata } from "next";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Check your inbox" };

export default function VerifySentPage() {
  return (
    <AuthShell
      title="Check your inbox"
      subtitle="A verification link is on its way."
      footer={
        <>
          Wrong address?{" "}
          <Link href="/signup" className="font-semibold text-primary hover:underline">
            Start over
          </Link>
        </>
      }
    >
      <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-surface-2 p-6 text-center animate-fade-up">
        <MailCheck className="size-10 text-success" />
        <p className="text-sm leading-relaxed text-fg-muted">
          Click the link in the email to activate your account. The link expires in 24 hours.
        </p>
        <Link href="/login">
          <Button variant="secondary">Continue to sign in</Button>
        </Link>
      </div>
    </AuthShell>
  );
}
