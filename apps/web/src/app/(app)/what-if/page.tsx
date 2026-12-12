import type { Metadata } from "next";
import { PhasePlaceholder } from "@/components/app/phase-placeholder";

export const metadata: Metadata = { title: "What-If lab" };

export default function WhatIfPage() {
  return (
    <PhasePlaceholder
      phase="Phase 5 — XAI"
      title="What-If lab"
      description="Perturb feature values and watch the anomaly score respond — counterfactual simulation before you act."
      bullets={[
        "Feature sliders seeded from the latest prediction",
        "Live re-scoring through the model API",
        "Saved simulations persisted to whatif_simulations",
        "Delta view: which change would have prevented the alert",
      ]}
    />
  );
}
