"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { Wordmark } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { GlassButton, GlassNavbar } from "@/components/glass";
import { cn } from "@/lib/utils";

const NAV = [
  { label: "Platform", href: "#platform" },
  { label: "How it works", href: "#how-it-works" },
  { label: "Principles", href: "#principles" },
];

const MENU_ID = "landing-mobile-nav";

/**
 * Floating glass header for the marketing site.
 *
 * The pill itself is `GlassNavbar` (variant pill, `lg-blur` refraction). A
 * passive scroll listener flips a `scrolled` state after ~24px, which deepens
 * the refraction (inline backdrop-filter) and drops a heavier depth shadow on
 * a sibling layer so `.lg`'s inset bevel is never overridden.
 */
export function LandingHeader() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const reduce = useReducedMotion() ?? false;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  /* Esc dismisses the open mobile sheet. */
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <div className="fixed inset-x-0 top-0 z-50 px-3">
      <div className="relative mx-auto mt-3 h-14 max-w-6xl">
        {/* depth shadow — sibling layer, so it never clobbers the .lg bevel */}
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 rounded-[28px] transition-[box-shadow,opacity] duration-500",
            scrolled
              ? "opacity-100 shadow-[0_26px_64px_-26px_hsl(var(--shadow-depth)/0.95)]"
              : "opacity-60 shadow-[0_12px_44px_-30px_hsl(var(--shadow-depth)/0.55)]",
          )}
        />

        <GlassNavbar
          className="mt-0 h-full transition-[backdrop-filter] duration-300"
          style={
            scrolled
              ? {
                  backdropFilter: "blur(20px) saturate(1.7)",
                  WebkitBackdropFilter: "blur(20px) saturate(1.7)",
                }
              : undefined
          }
        >
          <Link href="/" aria-label="TraceForge AI home" className="shrink-0">
            <Wordmark />
          </Link>

          <nav className="ml-auto hidden items-center gap-1 md:flex" aria-label="Primary">
            {NAV.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="rounded-lg px-3 py-2 text-sm text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2 md:ml-3">
            <ThemeToggle />
            <Link href="/login" className="hidden sm:block">
              <GlassButton variant="ghost" size="sm">
                Sign in
              </GlassButton>
            </Link>
            <Link href="/signup" className="hidden sm:block">
              <GlassButton size="sm">
                Start free
                <span aria-hidden>→</span>
              </GlassButton>
            </Link>
            <GlassButton
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              aria-expanded={open}
              aria-controls={MENU_ID}
              aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X /> : <Menu />}
            </GlassButton>
          </div>
        </GlassNavbar>
      </div>

      {/* mobile sheet — framer height/opacity, AnimatePresence, Esc-dismissable */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={MENU_ID}
            key="mobile-nav"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{
              duration: reduce ? 0 : 0.3,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="lg lg-blur mx-auto mt-2 max-w-6xl overflow-hidden rounded-[28px] md:hidden"
          >
            <nav aria-label="Mobile" className="flex flex-col gap-1 px-3 py-3">
              {NAV.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
                >
                  {item.label}
                </a>
              ))}
              <div className="mt-1 flex gap-2 border-t border-border pt-3">
                <Link href="/login" className="flex-1" onClick={() => setOpen(false)}>
                  <GlassButton variant="secondary" className="w-full">
                    Sign in
                  </GlassButton>
                </Link>
                <Link href="/signup" className="flex-1" onClick={() => setOpen(false)}>
                  <GlassButton className="w-full">Start free</GlassButton>
                </Link>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
