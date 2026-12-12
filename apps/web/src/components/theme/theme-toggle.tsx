"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";

/**
 * Dark/light toggle with a seamless theme swap:
 *  1. `html.theme-anim` gives every surface a 0.5s colour transition (see
 *     globals.css) so nothing snaps,
 *  2. a radial light-wipe expands from the button — GPU-only transform/opacity.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [wipe, setWipe] = useState<{ x: number; y: number; id: number } | null>(null);

  useEffect(() => setMounted(true), []);

  const isDark = resolvedTheme === "dark";

  const toggle = useCallback(() => {
    const next = isDark ? "light" : "dark";

    const rect = document.activeElement?.getBoundingClientRect?.();
    setWipe({
      x: rect ? rect.left + rect.width / 2 : window.innerWidth - 40,
      y: rect ? rect.top + rect.height / 2 : 40,
      id: Date.now(),
    });

    const root = document.documentElement;
    root.classList.add("theme-anim");
    setTheme(next);
    window.setTimeout(() => root.classList.remove("theme-anim"), 650);
  }, [isDark, setTheme]);

  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        className={className}
        aria-label={mounted ? `Switch to ${isDark ? "light" : "dark"} theme` : "Toggle theme"}
        onClick={toggle}
      >
        {mounted ? (
          isDark ? (
            <Sun className="text-warning transition-transform duration-500 hover:rotate-45" />
          ) : (
            <Moon className="text-primary transition-transform duration-500 hover:-rotate-12" />
          )
        ) : (
          <span className="size-4" />
        )}
      </Button>

      <AnimatePresence>
        {wipe && (
          <motion.span
            key={wipe.id}
            className="pointer-events-none fixed z-[200] rounded-full"
            style={{
              left: wipe.x,
              top: wipe.y,
              width: 8,
              height: 8,
              background:
                "radial-gradient(circle, color-mix(in srgb, var(--specular) 70%, transparent), transparent 70%)",
            }}
            initial={{ x: "-50%", y: "-50%", scale: 1, opacity: 0.9 }}
            animate={{ x: "-50%", y: "-50%", scale: 320, opacity: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            onAnimationComplete={() => setWipe(null)}
            aria-hidden
          />
        )}
      </AnimatePresence>
    </>
  );
}
