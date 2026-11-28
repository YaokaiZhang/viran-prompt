/**
 * The only real facts shown anywhere in Drawdown (from the product brief).
 * Real dataset outputs live in data/real and backtest.json; simulated illustrations live in sim.ts.
 */
export const FACTS = {
  rrf: { targetsDue: "31 Aug 2026", paymentsDue: "31 Dec 2026", paymentsDueDots: "31.12.2026" },
  eib: {
    project: "20210479",
    name: "Tallinn Sustainable Infrastructure",
    promoter: "City of Tallinn",
    amount: 100_000_000,
    amountLabel: "~€100M",
    signed: "23 Dec 2021",
    signedShort: "DEC 2021",
  },
  c2320: { case: "C-23/20", judgment: "17 Jun 2021" },
  frenchElections: { rounds: "15 & 22 Mar 2026" },
  viran: { tenders: 12_850, countries: 32, withDocuments: 5_877 },
} as const;
