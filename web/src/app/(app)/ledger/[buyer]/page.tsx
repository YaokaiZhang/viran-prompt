import type { Metadata } from "next";
import { CaseFile } from "@/components/ledger/Ledger";
import { BuyerView } from "@/components/ledger/Buyer";
import { EmptyState } from "@/components/shared/bits";
import { TALLINN_CASE } from "@/data/sim";
import { REAL_BUYERS } from "@/data/real";

export const dynamicParams = false;

export function generateStaticParams() {
  return [TALLINN_CASE.slug, ...Object.keys(REAL_BUYERS)].map((buyer) => ({ buyer }));
}

export async function generateMetadata({ params }: { params: Promise<{ buyer: string }> }): Promise<Metadata> {
  const { buyer } = await params;
  if (buyer === TALLINN_CASE.slug) return { title: "Tallinn case file — Drawdown" };
  const b = REAL_BUYERS[buyer];
  return { title: `${b ? b.name : "Unknown buyer"} — Drawdown` };
}

export default async function Page({ params }: { params: Promise<{ buyer: string }> }) {
  const { buyer } = await params;
  if (buyer === TALLINN_CASE.slug) return <CaseFile />;
  const b = REAL_BUYERS[buyer];
  if (!b) {
    return (
      <div className="page border-t border-ink pt-16">
        <h1 className="sr-only">Buyer</h1>
        <EmptyState line="No buyer found." href="/ledger" linkLabel="All buyers" />
      </div>
    );
  }
  return <BuyerView slug={buyer} b={b} />;
}
