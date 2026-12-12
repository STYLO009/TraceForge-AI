import type { Metadata } from "next";
import { InvestigateView } from "@/components/app/investigate-view";

export const metadata: Metadata = { title: "Investigate" };

export default function InvestigatePage() {
  return <InvestigateView />;
}
