import type { Metadata } from "next";
import { PhasePlaceholder } from "@/components/app/phase-placeholder";

export const metadata: Metadata = { title: "Models" };

export default function ModelsPage() {
  return (
    <PhasePlaceholder
      phase="Phase 3 — ML pipeline"
      title="Model performance & quantization"
      description="Versioned models with precision/recall/F1, root-cause ranking accuracy, inference latency and memory — plus quantization comparison."
      bullets={[
        "Registry rows already seeded (isolation-forest 1.2.0, xgboost-rca 0.9.1)",
        "Training CLI with incident-level splits (no leakage)",
        "Precision / recall / F1 / root-cause ranking accuracy charts",
        "GGUF 4-bit vs FP16 latency + quality comparison",
      ]}
    />
  );
}
