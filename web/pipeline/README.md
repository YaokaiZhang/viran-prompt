# Drawdown data pipeline

Turns the PromptHack 05 parquet files, plus the TED record of the dataset's buyers, into the JSON the web app reads.
Every number the app shows is measured by this build; every alert lists the notices behind it.

```bash
pip install -r web/pipeline/requirements.txt
DATA_DIR=/path/to/folder/with/parquets TED_CACHE=/path/to/ted_cache python web/pipeline/build.py   # ~7-10 min
```

The dataset is licensed and holds personal data, so it is never copied into the repo; neither are the TED caches. The
pipeline never reads the `raw` column or any contact fields, and never requests winner names from TED.

## Sources

| Source | What | How |
|---|---|---|
| Dataset `notices.parquet` | TED from Dec 2025 plus national portals, 2012-2026 | `load.load()` |
| TED archive | Every TED notice 2017-01 .. 2025-11 of the dataset's buyers (EU/EEA), ~1.4M notices, ~5,300 buyers | `ted_history.py` -> `$TED_CACHE/ted_history.parquet` |
| TED 2026 | Same buyers, 2025-12-01 .. 2026-11-27 | `ted_history.py --from 2025-12-01 --to 2026-11-27 --out ted_2026.parquet --source ted_live` |
| TED API (live) | City of Tallinn calls for one case file | `ted_tallinn.py` |

`load.load_history()` appends both TED files to the dataset and dedupes by notice ref (dataset rows win). If the cache is
missing the build prints a warning: without the archive it falls back to the old rule-based alerts; without the 2026 file it
uses the dataset's own 2026 notices for features (with a caveat in meta.json) and, for the 2026 check, the ML review's
TED fetch for a random sample of buyers (`$TED2026_SAMPLE`).

**Why the TED record.** The dataset holds only a few percent of its buyers' TED calls (measured each build:
`model.json dataset_labels.coverage_share`). Scored on dataset labels, most correct flags look like misses, so precision
cannot be measured. All labels therefore come from the complete TED record ("complete record" = TED archive + TED 2026,
restricted to buyers the TED fetch covers), never from dataset-only notices.

## The model (`predict.py`)

- **Unit**: (buyer, CPV division) pair at a cut-off C. Buyer = country + normalised name; division = first 2 digits of the
  main CPV. **Universe**: pairs with any notice in the 5 years before C.
- **Target**: at least one call for tenders (first competition notice of a tender) from the pair in the target month.
- **17 features**, all from notices published before C: calls in the pair all-time / 12 m / 24 m (log); buyer's calls 12 m
  and all-time (log); country x division calls 12 m (log); recency exp(-days/365); the division's share of the buyer's calls;
  cadence closeness exp(-|last call + median gap - target|/60 d); calls in the same month 1, 2, 3 years earlier (log) and the
  share of years with a call in that calendar month; planned-purchase notice 15-315 days old and not followed by a call;
  cancellation 0-195 days old and not relaunched; PINs in the last 12 months (log); contracts ending from 30 days before to
  270 days after the target month (log).
- **Score**: standardised logistic regression. The fitted numbers (mu, sd, coef, intercept) are written to `model.json`
  (lead-3 model) and `meta.json` (`model.leads`, one model per lead 0-8, plus 3-month-window models), so any score can be
  recomputed by hand.
- **Reasons**: contributions coef x standardised value, summed within a reason group (past calls, buyer activity, market,
  planned purchase, cancellation, contract end, cadence, same month in earlier years); the top 3 positive groups become plain
  sentences with evidence notices ("Published 14 calls in this division in 2 years (last 12 Aug 2026)", "Usually every 365
  days -> due in March", "Planned-purchase notice of 2 Jul 2026 not yet followed by a call", "A contract ends Apr 2027",
  "Called in Mar in 2024 and 2025").
- **Tiers**: likely = p >= 0.5, watch = p >= 0.2 in the peak month. Their measured precision / recall / flags per month are in
  `model.json tiers`.
- **Not in the score**: EIB loans, cohesion projects, RRF payments, calendar seasonality and year-end effects were tested and
  add nothing to a known buyer's call timing (`model.json tested_sources`). New divisions for a known buyer (cold start) are
  too rare to alert on (`model.json cold_start`).

## Test protocol

- **Archive walk-forward**: monthly cut-offs Jan 2024 .. Aug 2025; scored month = cut-off + 3 (Apr 2024 .. Nov 2025). For each
  test cut-off C every method is fitted only on cut-offs from Jan 2020 with C' <= C - 4 months (outcome closed). Training rows
  are sampled to 600,000 (fixed seed); every test pair is scored.
- **Compared**: the model; the current rules (`rules.py` run on the same visible data, weights learned on closed months as
  in `backtest.py`); calls in the last 12 months; same month last year; repeat buyer. Baselines are calibrated with isotonic
  regression on the same training rows.
- **Metrics**: AP, precision@20/100/500 (per month, averaged), recall at 2,000 flags a month (denominator = every pair with a
  call that month, including pairs outside the universe), Brier skill vs the training base rate, calibration bins, a
  precision/recall/FP/FN table per threshold (per month), tiers, segments, an ablation (counts / + signals / + same-month
  features, refitted every 5 months).
- **2026 check**: cut-offs Mar .. Aug 2026, scored Jun .. Nov 2026, labels from TED 2026 (all covered buyers when
  `ted_2026.parquet` is present; otherwise the ML review's random-buyer sample). Nov 2026 is partial (to 27 Nov).
- **Market volume**: calls per country x division per month among tracked buyers, forecast = trailing 12-month mean, 3 months
  ahead, backtested Apr 2023 onwards (WAPE). A seasonal index is reported for country totals.
- **Production**: cut-off = first day after the data; one model per lead 0-8 (Dec 2026 .. Aug 2027), each trained on the 12
  latest cut-offs whose outcome (3-month window) is complete.

## Caveats

- Selection bias: the TED archive covers only buyers that appear in the dataset, so every number describes those buyers.
- Name matching: TED notices are kept when the TED buyer name equals the dataset spelling after normalisation (2026
  spellings); renamed buyers have gaps.
- Documents exist only from about Jun 2026, so no document-based signal can be tested at a 3-month lead.

## Outputs

| File | What |
|---|---|
| `src/data/model.json` | The model's walk-forward results, coefficients, tiers, calibration, ablation, market forecast, tested sources. |
| `src/data/backtest.json` | The old rules' backtest on dataset labels (kept for reference; dataset labels understate precision). |
| `src/data/real/alerts.json` | Model alerts for the next 9 months (tier, p per month, peak, 3-month window chance, reasons, evidence), plus 15 "stop" items. |
| `src/data/real/cases.json` | Real hits, false alarms and misses from the archive walk-forward, with the notices. |
| `src/data/real/buyers.json` | Notice timelines for every buyer named in alerts, stops or cases. |
| `src/data/real/cliff.json` | EU-funded TED calls per month and country. |
| `src/data/real/meta.json` | Dataset counts, per-lead model coefficients, sources, caveats; old rule definitions and stats. |

Types are in `src/data/real/types.ts`. Import from `src/data/real/index.ts`.

## Units

- **Buyer**: country + normalised buyer name (lowercase, no accents, no punctuation).
- **Category**: CPV division (first 2 digits) of the main CPV code. The NEIGHBOUR rule uses CPV group (3 digits).
- **Tender**: a `tender_id`. Its call date is the date of its first `competition` notice.

## Old rules (evidence only)

The rules below are no longer the score: they are scored as a baseline in the walk-forward test, and in alerts they are listed as evidence when they fire. Each rule flags a (buyer, CPV division) pair and gives a predicted publication window.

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

## Old rules backtest (backtest.json)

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
