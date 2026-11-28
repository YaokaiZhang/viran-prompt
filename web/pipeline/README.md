# Drawdown data pipeline

Turns the PromptHack 05 parquet files into the JSON the web app reads. All rules are explicit and every alert lists the notices behind it.

```bash
pip install -r web/pipeline/requirements.txt
DATA_DIR=/path/to/folder/with/parquets python web/pipeline/build.py   # ~30 s
```

The dataset is licensed and holds personal data, so it is never copied into the repo. The pipeline never reads the `raw` column or any contact fields.

One step uses the network: `ted_tallinn.py` asks the open TED API for City of Tallinn construction calls from Dec 2021 to Dec 2024. These fill `tallinn_ted_matches` for the Tallinn case file. If the API cannot be reached, the build keeps the previous value.

## Outputs

| File | What |
|---|---|
| `src/data/backtest.json` | Rolling backtest (the Proof page). Same shape as before, plus extra fields. |
| `src/data/real/alerts.json` | 60 alerts for Dec 2026 onwards, ranked, plus 15 "stop" items. |
| `src/data/real/cases.json` | 8 real hits from the backtest ("signal public on X, call came on Y"), plus 2 false alarms and 1 miss. |
| `src/data/real/buyers.json` | Notice timelines for every buyer named in alerts, stops or cases. |
| `src/data/real/cliff.json` | EU-funded TED calls per month and country. |
| `src/data/real/meta.json` | Dataset counts, rule definitions, measured rule stats and learned weights. |

Types are in `src/data/real/types.ts`. Import from `src/data/real/index.ts`.

## Units

- **Buyer**: country + normalised buyer name (lowercase, no accents, no punctuation).
- **Category**: CPV division (first 2 digits) of the main CPV code. The NEIGHBOUR rule uses CPV group (3 digits).
- **Tender**: a `tender_id`. Its call date is the date of its first `competition` notice.

## Rules

Each rule flags a (buyer, CPV division) pair and gives a predicted publication window.

| Key | One-line rule | Window |
|---|---|---|
| PIN | A prior information notice from B in D, not yet followed by a call from B in D. Direct-award notices are excluded (VEAT, eForms subtypes 25-28). | PIN + 30 d to + 300 d |
| RELAUNCH | B cancelled a procedure in D and has published no call in D since. | cancellation + 14 d to + 180 d |
| EXPIRY | A contract of B in D has a known end date (lot end, TED duration end, or award date + duration). | end - 270 d to end + 30 d |
| CADENCE | B has published 2 or more calls in D. The next call is expected at last call + median gap. | ± max(45 d, 25% of the gap) |
| NEIGHBOUR | A buyer in NUTS2 region R bought CPV group G for the first time in the last 180 days. Other buyers active in R that never bought G are flagged. | cut-off to first purchase + 540 d |

**Score.** The score is the sum of the weights of the rules that fired, capped at 0.95. A weight is the rule's measured hit rate: how often a pair it flagged for a month published a call in that month. Weights are smoothed with a Beta(1,9) prior.

**Learning.** Weights are re-estimated before each cut-off. Only "shadow" runs whose outcome month had already closed are used; shadow runs go monthly from Jul 2025. A rule whose weight falls below the naive baseline's own hit rate is switched off. With this data, learning switches off NEIGHBOUR.

**Not implemented: a document forward-reference rule.** Documents only exist from about Jun 2026, so a 3-month lead cannot be backtested.

## Backtest

- **Cut-offs**: 1 Mar to 1 Aug 2026, one per month. At each cut-off, only notices published before it are visible.
- **Scored month**: cut-off + 3 months (Jun to Nov 2026).
- **`drawdown_pct`**: share of the scored month's tenders whose (buyer, division) was flagged at the cut-off. Tenders with no buyer or CPV count as misses.
- **`baseline_pct`**: the same share for the naive baseline. It flags every pair that had a call before the cut-off ("repeat buyer"). A literal "same month last year" is also reported. It is weak here because TED history only starts in Dec 2025.
- **Also reported**:
  - precision of flags;
  - precision@k;
  - the baseline cut to Drawdown's flag count (`same_budget`);
  - Brier skill;
  - lift on first-time pairs;
  - learned vs static weights;
  - `matchable_pct`, the ceiling: the share of calls whose buyer + division was seen before the cut-off.
