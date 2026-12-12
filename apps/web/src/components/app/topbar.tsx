"use client";

import { signOut } from "next-auth/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, LogOut, Menu, User } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { LiquidGlass } from "@/components/glass/liquid-glass";
import { NAV_ITEMS } from "@/components/app/sidebar";

type Me = {
  user: { id: string; name: string | null; email: string | null; image: string | null };
  workspaces: Array<{ id: string; name: string; role: string }>;
};

/** Floating liquid-glass application header. */
export function Topbar({ onMenuClick }: { onMenuClick: () => void }) {
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then(setMe)
      .catch(() => setMe(null));
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const current = NAV_ITEMS.find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
  const workspace = me?.workspaces[0];
  const initials = (me?.user.name ?? me?.user.email ?? "?")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="sticky top-3 z-30 px-3 pt-3 sm:px-4">
      <LiquidGlass
        as="div"
        blur
        radius="xl"
        interactive={false}
        className="flex h-14 items-center justify-between gap-3 px-3 sm:px-4"
      >
        <div className="relative z-[1] flex min-w-0 items-center gap-3">
          <Button
            variant="ghost"
            size="icon-sm"
            className="lg:hidden"
            aria-label="Open navigation"
            onClick={onMenuClick}
          >
            <Menu />
          </Button>
          <div className="min-w-0">
            <motion.p
              key={current?.href ?? "workspace"}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="truncate font-display text-sm font-semibold text-fg"
            >
              {current?.label ?? "Workspace"}
            </motion.p>
            <p className="truncate text-[11px] text-fg-subtle">
              {workspace ? `${workspace.name} · ${workspace.role}` : "loading workspace…"}
            </p>
          </div>
        </div>

        <div className="relative z-[1] flex items-center gap-1.5">
          <span className="hidden items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-1 text-[10px] font-bold tracking-wide text-warning sm:inline-flex">
            <span className="size-1.5 rounded-full bg-warning animate-pulse-soft" aria-hidden />
            SIMULATED
          </span>
          <ThemeToggle />

          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="lg-soft flex items-center gap-1.5 rounded-xl py-1 pl-1 pr-2 transition-colors hover:border-[color-mix(in_srgb,var(--accent)_40%,transparent)]"
            >
              <span className="flex size-8 items-center justify-center rounded-lg bg-[linear-gradient(135deg,var(--primary),var(--accent))] text-[11px] font-bold text-white">
                {initials}
              </span>
              <ChevronDown className="size-3.5 text-fg-subtle" aria-hidden />
            </button>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  role="menu"
                  initial={{ opacity: 0, y: -8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.98 }}
                  transition={{ type: "spring", stiffness: 460, damping: 34 }}
                  className="lg lg-blur absolute right-0 top-full z-30 mt-2 w-60 origin-top-right rounded-2xl p-1.5"
                >
                  <div className="relative z-[1]">
                    <div className="border-b border-border px-3 py-2.5">
                      <p className="truncate text-sm font-semibold text-fg">
                        {me?.user.name ?? "—"}
                      </p>
                      <p className="truncate text-xs text-fg-subtle">{me?.user.email ?? ""}</p>
                    </div>
                    <Link
                      href="/settings"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-fg-muted hover:bg-[color-mix(in_srgb,var(--specular)_10%,transparent)] hover:text-fg"
                    >
                      <User className="size-4" /> Account settings
                    </Link>
                    <button
                      role="menuitem"
                      onClick={() => signOut({ callbackUrl: "/" })}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-danger hover:bg-[color-mix(in_srgb,var(--danger)_14%,transparent)]"
                    >
                      <LogOut className="size-4" /> Sign out
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </LiquidGlass>
    </div>
  );
}
