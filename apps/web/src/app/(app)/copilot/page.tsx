import type { Metadata } from "next";
import { CopilotView } from "@/components/app/copilot-view";

export const metadata: Metadata = { title: "Copilot" };

export default function CopilotPage() {
  return <CopilotView />;
}
