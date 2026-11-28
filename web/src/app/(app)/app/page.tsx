import type { Metadata } from "next";
import { BidBook } from "@/components/app/BidBook";

export const metadata: Metadata = { title: "Bid book — Drawdown" };

export default function Page() {
  return <BidBook />;
}
