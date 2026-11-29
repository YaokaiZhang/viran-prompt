import type { Metadata } from "next";
import { ProofView } from "@/components/proof/Proof";

export const metadata: Metadata = { title: "Proof — Drawdown" };

export default function Page() {
  return <ProofView />;
}
