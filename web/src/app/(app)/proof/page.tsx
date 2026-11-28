import type { Metadata } from "next";
import { ProofView } from "@/components/proof/Proof";
import backtest from "@/data/backtest.json";

export const metadata: Metadata = { title: "Proof — Drawdown" };

export default function Page() {
  return <ProofView backtest={backtest} />;
}
