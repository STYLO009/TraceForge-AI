"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ types */

export type ToastTone = "info" | "success" | "warning" | "danger";

export type ToastInput = {
  title: string;
  description?: string;
  tone?: ToastTone;
  /** ms before auto-dismiss; 0 keeps it until dismissed. */
  duration?: number;
};

type ToastItem = ToastInput & { id: number };

/* ----------------------------------------------------------------- context */

type Ctx = { push: (t: ToastInput) => number; dismiss: (id: number) => void };

const ToastContext = React.createContext<Ctx | null>(null);

export function useToast(): Ctx {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}

/* ------------------------------------------------------------------ icons */

const TONE: Record<ToastTone, { icon: React.ElementType; cls: string }> = {
  info: { icon: Info, cls: "text-accent" },
  success: { icon: CheckCircle2, cls: "text-success" },
  warning: { icon: AlertTriangle, cls: "text-warning" },
  danger: { icon: XCircle, cls: "text-danger" },
};

/* ----------------------------------------------------------------- provider */

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const seq = React.useRef(0);
  const reduce = useReducedMotion();

  const dismiss = React.useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = React.useCallback(
    (t: ToastInput) => {
      const id = ++seq.current;
      setItems((prev) => [...prev.slice(-3), { ...t, id }]);
      const duration = t.duration ?? (t.tone === "danger" ? 8000 : 4500);
      if (duration > 0) window.setTimeout(() => dismiss(id), duration);
      return id;
    },
    [dismiss],
  );

  const value = React.useMemo(() => ({ push, dismiss }), [push, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-4"
        role="status"
        aria-live="polite"
      >
        <AnimatePresence initial={false}>
          {items.map((t) => {
            const { icon: Icon, cls } = TONE[t.tone ?? "info"];
            return (
              <motion.div
                key={t.id}
                layout
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: -18, scale: 0.95 }}
                animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.96 }}
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="lg lg-blur pointer-events-auto relative w-full max-w-md rounded-2xl px-4 py-3"
              >
                <div className="relative z-[1] flex items-start gap-3">
                  <Icon className={cn("mt-0.5 size-4 shrink-0", cls)} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-fg">{t.title}</p>
                    {t.description && (
                      <p className="mt-0.5 text-xs leading-relaxed text-fg-muted">{t.description}</p>
                    )}
                  </div>
                  <button
                    onClick={() => dismiss(t.id)}
                    aria-label="Dismiss notification"
                    className="rounded-md p-1 text-fg-subtle transition-colors hover:text-fg"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
                {(t.duration ?? 4500) > 0 && (
                  <motion.span
                    className="absolute bottom-0 left-0 h-0.5 rounded-full bg-gradient-to-r from-primary to-accent"
                    initial={{ width: "100%" }}
                    animate={{ width: "0%" }}
                    transition={{ duration: (t.duration ?? 4500) / 1000, ease: "linear" }}
                    aria-hidden
                  />
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
