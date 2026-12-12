/**
 * AmbientBackdrop — the obsidian stage every glass surface refracts.
 *
 * Fixed, pointer-events-none, transform-only animation (compositor friendly)
 * and a single `filter: blur()` layer that never changes size, so the browser
 * can cache it instead of re-blurring every frame.
 */
export function AmbientBackdrop({ className }: { className?: string }) {
  return (
    <div className={className ?? "ambient"} aria-hidden>
      <span
        className="ambient__orb left-[-12%] top-[-18%] size-[46vw] min-w-[320px]"
        style={{ background: "radial-gradient(closest-side, var(--aurora-a), transparent)", animationDelay: "0s" }}
      />
      <span
        className="ambient__orb right-[-10%] top-[8%] size-[38vw] min-w-[280px]"
        style={{ background: "radial-gradient(closest-side, var(--aurora-b), transparent)", animationDelay: "-9s" }}
      />
      <span
        className="ambient__orb bottom-[-22%] left-[28%] size-[42vw] min-w-[300px]"
        style={{ background: "radial-gradient(closest-side, var(--aurora-c), transparent)", animationDelay: "-17s" }}
      />
      <span className="ambient__grid" />
    </div>
  );
}
