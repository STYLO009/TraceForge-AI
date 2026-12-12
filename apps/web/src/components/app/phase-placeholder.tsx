import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/**
 * Honest placeholder for features delivered in later phases of the
 * implementation plan — never pretends to be functional.
 */
export function PhasePlaceholder({
  title,
  description,
  phase,
  bullets,
}: {
  title: string;
  description: string;
  phase: string;
  bullets: string[];
}) {
  return (
    <div className="space-y-5 animate-fade-up">
      <div>
        <Badge variant="accent">{phase}</Badge>
        <h1 className="font-display mt-3 text-2xl font-bold tracking-tight text-fg">{title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-fg-muted">{description}</p>
      </div>

      <Card className="p-6">
        <p className="text-sm font-semibold text-fg">Planned for this surface:</p>
        <ul className="mt-3 space-y-2">
          {bullets.map((b) => (
            <li key={b} className="flex items-start gap-2.5 text-sm text-fg-muted">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
              {b}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex gap-2 border-t border-border pt-4">
          <Link href="/dashboard">
            <Button variant="secondary" size="sm">
              Back to dashboard
            </Button>
          </Link>
          <Link href="/incidents">
            <Button variant="ghost" size="sm">
              Browse incidents
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
