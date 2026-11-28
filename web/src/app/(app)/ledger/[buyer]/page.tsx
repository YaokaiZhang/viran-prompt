import type { Metadata } from "next";
import { LedgerView, CaseFile } from "@/components/ledger/Ledger";
import { EmptyState } from "@/components/shared/bits";
import { getLedger, LEDGER_SLUGS, TALLINN_CASE } from "@/data/sim";

export function generateStaticParams() {
  return [TALLINN_CASE.slug, ...LEDGER_SLUGS].map((buyer) => ({ buyer }));
}

export async function generateMetadata({ params }: { params: Promise<{ buyer: string }> }): Promise<Metadata> {
  const { buyer } = await params;
  if (buyer === TALLINN_CASE.slug) return { title: "Tallinn case file — Drawdown" };
  const l = getLedger(buyer);
  return { title: `${l ? l.buyer : "Unknown buyer"} — Ledger — Drawdown` };
}

export default async function Page({ params }: { params: Promise<{ buyer: string }> }) {
  const { buyer } = await params;
  if (buyer === TALLINN_CASE.slug) return <CaseFile />;
  const ledger = getLedger(buyer);
  if (!ledger) {
    return (
      <div className="page border-t border-ink pt-16">
        <h1 className="sr-only">Ledger</h1>
        <EmptyState line="No pots found for this buyer." href="/app" linkLabel="Back to bid book" />
      </div>
    );
  }
  return <LedgerView ledger={ledger} />;
}
