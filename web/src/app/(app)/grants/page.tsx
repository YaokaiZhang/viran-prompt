import type { Metadata } from "next";
import { GrantsView } from "@/components/cliff/GrantTender";

export const metadata: Metadata = { title: "Grant → tender — Drawdown" };

export default function Page() {
  return <GrantsView />;
}
