"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Polling fetch hook used by live dashboard views.
 * Re-fetches on an interval, exposes error + last-updated, and cleans up.
 */
export function usePoll<T>(url: string, intervalMs = 20_000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.error?.message ?? `Request failed (${res.status})`);
        return;
      }
      setData((await res.json()) as T);
      setUpdatedAt(new Date());
      setError(null);
    } catch {
      setError("Network error");
    }
  }, [url]);

  useEffect(() => {
    load();
    timer.current = setInterval(load, intervalMs);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [load, intervalMs]);

  return { data, error, updatedAt, reload: load };
}
