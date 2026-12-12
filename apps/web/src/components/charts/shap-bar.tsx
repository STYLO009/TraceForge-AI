import { cn } from "@/lib/utils";

/**
 * Single SHAP contribution bar: positive values push toward anomaly (red),
 * negative values push toward normal (emerald). `value` is the contribution
 * weight in [0, 1] — bars are scaled to the contribution magnitude.
 */
export function ShapBar({ feature, value }: { feature: string; value: number }) {
  const pct = Math.min(100, Math.abs(value) * 100);
  const positive = value >= 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-mono text-fg-muted">{feature}</span>
        <span
          className={cn(
            "font-mono font-semibold",
            positive ? "text-danger" : "text-success",
          )}
        >
          {positive ? "+" : ""}
          {value.toFixed(2)}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-700",
            positive ? "bg-danger/80" : "bg-success/80",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
