import type { Metadata } from "next";
import { BuyerIndex } from "@/components/ledger/Buyer";
import { REAL_BUYERS } from "@/data/real";

export const metadata: Metadata = { title: "Buyers — Drawdown" };

export default function Page() {
  const buyers = Object.entries(REAL_BUYERS).sort(([, a], [, b]) =>
    b.alerts.length - a.alerts.length || b.cases.length - a.cases.length || b.stops.length - a.stops.length || a.name.localeCompare(b.name));
  return <BuyerIndex buyers={buyers} />;
}
