import type { Metadata } from "next";
import { ExplainabilityStudio } from "@/components/app/explainability-view";

export const metadata: Metadata = { title: "Explainability" };

export default function ExplainabilityPage() {
  return <ExplainabilityStudio />;
}
