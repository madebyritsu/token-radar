[![Build the best token launch radar](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/madebyritsu/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/madebyritsu/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Radar — pre-token protocols, valued from their own record

A dashboard for the make.fun bounty **Build the best token launch radar**
(`token-radar-01`). It ranks the 198 pre-token protocols in the DeFiLlama
snapshot of 2026-11-14 by an implied value, with an honest range, and shows
how to farm each one. Nothing here claims a token will launch, and no value
is ever shown as a single certain number.

## Model: honest-1

- **Value if it launches** — a log-log fit on the 128 priced protocols in the
  snapshot: `log10(mcap) = 3.02 + 0.52 × log10(TVL)`, R² 0.19, n=128. The fit
  is weak on purpose: the ranges below are wide because the data is.
- **Token odds** — the share of protocols in the same age band that record a
  token (leave-one-out Brier 0.219 against a 0.252 constant base rate, n=645).
  Odds are a base rate, not a forecast.
- **Implied value** = value-if-launches × token odds.
- **Ranges** — 200 bootstrap refits (seed 20261114, deterministic). The value
  range (P10/P25/P75/P90) is a prediction interval: each refit also draws one
  residual from its own fit, so the range carries the scatter of actual market
  caps around the curve. The rank range is the same refits rescored without
  that draw: how the ranking moves when the curve is refit. Walk-forward
  check: 56% of newer priced protocols' caps fall inside P25–P75 (stated 50%)
  and 75% inside P10–P90 (stated 80%), over 48 protocols.
- **Farm verdicts** — default scenario: deposit 0.02% of TVL (min $50), 7% of
  implied value to farmers, 12-week horizon, gas per transaction per chain.
  FARM ≥ $50/hour, MARGINAL ≥ $0, SKIP below that. The sliders on the board
  move the scenario and the verdicts move with it.

## Accounting — all 758 snapshot protocols in exactly one group

198 ranked (40 watchlist + 158 early, off the watchlist) · 128 priced ·
288 token recorded, no usable cap · 144 out (bridge 43, liquid staking 43,
exchange 42, versioned or wrapped 16). Snapshot sha256
`42a71213…` (full hash in the dashboard footer).

## Run it

```sh
# from this directory; the snapshot lives in the kit next door
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../kit/input/snapshot.json
```

That writes `out/board.json`, `out/data.js`, `out/dashboard/`,
`out/screenshots/` and `out/dossier.json`. Two runs are byte-identical.

## Verify the dashboard

```sh
PYTHONPATH=/home/hatch/.local/lib/python3.12/site-packages python3 ../scripts/shots.py
```

Headless Chromium at 1440×810: renders 198 rows, exercises search, filters,
tabs, detail view, sliders and CSV/JSON downloads, checks mobile width
(390 px, no horizontal overflow), and writes the three gate screenshots
(`1-board.jpg`, `2-detail.jpg`, `3-filtered.jpg`, JPEG q85) into
`screenshots/`. Expect 0 console errors and 0 failed requests.

## Layout

- `main.ts` — reads the snapshot, scores the board, writes the outputs.
- `lib/model.ts` — the model: fit, odds, bootstrap, farm math, accounting.
- `dashboard/` — the page: `index.html`, `app.css`, `app.js` (43.5 KB total,
  under the 64 KB dossier text cap). No network calls; all data is local.
- `screenshots/` — the three submission screenshots.
- `vendor/makefun-board.ts` — the kit's board library, unmodified.
- `out/` — generated outputs (git-ignored).

## License

MIT — see `LICENSE`.
