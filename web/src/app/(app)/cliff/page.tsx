import type { Metadata } from "next";
import { CliffView } from "@/components/cliff/Cliff";

export const metadata: Metadata = { title: "The cliff — Drawdown" };

export default function Page() {
  return <CliffView />;
}
