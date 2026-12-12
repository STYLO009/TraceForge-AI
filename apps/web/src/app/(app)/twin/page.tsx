import type { Metadata } from "next";
import { TwinView } from "@/components/app/twin-view";

export const metadata: Metadata = { title: "Digital twin" };

export default function TwinPage() {
  return <TwinView />;
}
