import type { Metadata } from "next";
import { ProofView } from "@/components/proof/Proof";
import { forecastSeal } from "@/lib/forecast";

export const metadata: Metadata = { title: "Proof — Drawdown" };

export default function Page() {
  const { hash, frozen, count } = forecastSeal();
  return <ProofView hash={hash} frozen={frozen} count={count} />;
}
