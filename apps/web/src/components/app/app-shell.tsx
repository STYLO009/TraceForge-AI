"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Sidebar } from "@/components/app/sidebar";
import { Topbar } from "@/components/app/topbar";
import { PageTransition } from "@/components/glass/page-transition";
import { GlassFooter } from "@/components/glass/glass-footer";

const COLLAPSE_KEY = "tf.nav.collapsed";

/**
 * App chrome: a floating glass sidebar (collapsible, persisted), a floating
 * glass header, cinematic route transitions and a minimal glass footer.
 * Below `lg` the sidebar becomes a slide-in overlay drawer.
 */
export function AppShell({
  workspaceName,
  children,
}: {
  workspaceName: string;
  children: React.ReactNode;
}) {
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const reduce = useReducedMotion();

  // hydrate the preference after mount (never during SSR)
  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === "1");
    } catch {
      /* storage unavailable — default to expanded */
    }
  }, []);

  const toggle = () =>
    setCollapsed((v) => {
      const next = !v;
      try {
        window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });

  return (
    <div className="flex min-h-dvh">
      {/* desktop sidebar */}
      <div className="hidden lg:block">
        <Sidebar
          workspaceName={workspaceName}
          collapsed={collapsed}
          onToggle={toggle}
          layoutId="nav-desktop"
        />
      </div>

      {/* mobile drawer */}
      <AnimatePresence>
        {drawer && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              className="absolute inset-0 bg-black/55 backdrop-blur-[3px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawer(false)}
              aria-hidden
            />
            <motion.div
              className="absolute left-0 top-0 h-full"
              initial={reduce ? { opacity: 0 } : { x: -40, opacity: 0 }}
              animate={reduce ? { opacity: 1 } : { x: 0, opacity: 1 }}
              exit={reduce ? { opacity: 0 } : { x: -40, opacity: 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
            >
              <Sidebar
                workspaceName={workspaceName}
                onNavigate={() => setDrawer(false)}
                layoutId="nav-mobile"
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenuClick={() => setDrawer(true)} />

        <main id="main" className="flex-1 px-3 pb-4 pt-2 sm:px-4">
          <div className="mx-auto max-w-7xl">
            <PageTransition>{children}</PageTransition>
          </div>
        </main>

        <GlassFooter compact />
      </div>
    </div>
  );
}
