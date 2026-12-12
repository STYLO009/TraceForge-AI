"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

type Status = "verifying" | "ok" | "error";

function VerifyEmail() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") ?? "";
  const [status, setStatus] = useState<Status>(token ? "verifying" : "error");
  const [message, setMessage] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;

    fetch("/api/auth/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (res.ok) {
          setStatus("ok");
          setMessage(data.message ?? "Email verified.");
          setTimeout(() => router.push("/login"), 1800);
        } else {
          setStatus("error");
          setMessage(data.error?.message ?? "Verification failed.");
        }
      })
      .catch(() => {
        setStatus("error");
        setMessage("Network error — please retry.");
      });
  }, [token, router]);

  return (
    <div className="flex flex-col items-center gap-4 py-6 text-center" role="status" aria-live="polite">
      {status === "verifying" && (
        <>
          <Loader2 className="size-9 animate-spin text-primary" />
          <p className="font-display font-semibold text-fg">Verifying your email…</p>
        </>
      )}

      {status === "ok" && (
        <>
          <CheckCircle2 className="size-10 text-success" />
          <div>
            <p className="font-display font-semibold text-fg">Email verified</p>
            <p className="mt-1 text-sm text-fg-muted">{message} Redirecting to sign in…</p>
          </div>
        </>
      )}

      {status === "error" && (
        <>
          <AlertTriangle className="size-10 text-warning" />
          <div>
            <p className="font-display font-semibold text-fg">Verification failed</p>
            <p className="mt-1 text-sm text-fg-muted">
              {message || "This verification link is invalid or has expired."}
            </p>
          </div>
          <div className="mt-1 flex gap-2">
            <Link href="/signup">
              <Button variant="secondary" size="sm">
                Request new link
              </Button>
            </Link>
            <Link href="/login">
              <Button size="sm">Sign in</Button>
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

export function VerifyEmailCard() {
  return (
    <Suspense fallback={<div className="skeleton h-40 rounded-xl" />}>
      <VerifyEmail />
    </Suspense>
  );
}
