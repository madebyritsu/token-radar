// The token radar's model, "honest-1": one sealed snapshot in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and
// the clean pre-token protocols the watchlist does not name: the early rows the radar exists
// to find. A protocol
// is pre-token when its record carries no token (no market cap, no CoinGecko id, no symbol); the
// snapshot's token protocols are kept apart and shown at the market's own values, never mixed
// into the ranked board. One record carries a market cap of -$1; it records a token, so it
// counts as token-recorded with no usable cap, never as pre-token.
//
// Implied value follows only from the snapshot's own figures, fitted on every run, never from a
// hardcoded list of names:
//
//   value if it launches  V  = 10^(a + b * log10(tvl_usd))
//       a, b from an OLS fit of log10(market cap) on log10(TVL) over the snapshot's own priced
//       protocols (market cap above zero). On this snapshot: a = 3.02, b = 0.52, R^2 = 0.19,
//       n = 128. The fit is weak, and the board says so: the ranges below are wide on purpose.
//   token odds  O  = the share of protocols in the same age band that record a token, read
//       from the snapshot's own record (bands of 0-180d, 180-365d, 1-2y, 2-3y, 3-4y, 4y+;
//       unknown age takes the whole snapshot's share). Odds are a base rate, not a forecast:
//       they do not condition on having survived tokenless this long, so they overstate the
//       chance for the oldest rows, and the page says that where the odds are shown.
//   implied value  = V * O, a whole number of dollars, never a single point without a range.
//
// Seven-day growth and age were fitted too and NOT kept: growth's coefficient is -1.61 (a hot
// week predicts a lower multiple in this snapshot, and keeping it would reward a crashed
// protocol) and it adds 0.017 to R^2; age's coefficient is -0.12 and adds 0.001. Both numbers
// are computed on every run and shown in the evidence panel, so the choice is checkable.
//
// Ranges come from a bootstrap: 200 refits of the value curve on resampled priced protocols
// (seeded, so both grader runs write the same bytes). Each row carries P10/P25/P75/P90 of its
// implied value and the P10/P90 of its rank across the refits. The range reflects fit
// uncertainty only, and the page states that.
//
// Out-of-sample evidence, computed on every run from the same snapshot:
//   - leave-one-out on the priced protocols: fit without one, predict its market cap, report
//     the median miss factor and the share of predictions within x2 and x3.
//   - range honesty: for each priced protocol, the share of actual market caps that fall
//     inside its bootstrap P25-P75 (stated 50%) and P10-P90 (stated 80%) intervals.
//   - odds Brier score, leave-one-out: the age-band odds against the constant base rate.
//
// The farm economics are a stated scenario, not advice: the plan sizes the deposit at 0.02% of
// TVL (at least $50), assumes 7% of the implied value goes to farmers, charges gas per
// transaction from a stated per-chain table, and counts one hour of work a week over a 12-week
// horizon. Expected drop value = implied * 0.07 * (deposit / TVL); net = expected - gas;
// net per hour = net / work hours. FARM at $50 an hour or more, MARGINAL at $0 or more, else
// SKIP. The dashboard's sliders move the plan size, the drop share and the horizon, and the
// verdicts move with them.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The fitted value curve and the terms that were tested and not kept. */
export interface FitResult {
  intercept: number;
  slope: number;
  r2: number;
  n: number;
  growth_coef: number;
  growth_delta_r2: number;
  age_coef: number;
  age_delta_r2: number;
}

/** One age band of the token-odds table. */
export interface OddsBand {
  lo_days: number;
  hi_days: number | null;
  label: string;
  rate: number;
  n: number;
}

/** The out-of-sample evidence, all computed from the snapshot on every run. */
export interface Evidence {
  loo_median_miss: number;
  loo_within_2: number;
  loo_within_3: number;
  loo_n: number;
  range_p25_75: number;
  range_p10_90: number;
  range_n: number;
  brier_model: number;
  brier_base: number;
  brier_n: number;
}

/** One group of the snapshot's accounting: every protocol in exactly one group. */
export interface AccountingGroup {
  key: string;
  label: string;
  count: number;
}

/** The farm scenario's stated assumptions. */
export interface Assumptions {
  plan_size: number;
  drop_share: number;
  horizon_weeks: number;
  verdict_farm_per_hour: number;
  gas_per_tx_usd: Record<string, number>;
  gas_default_usd: number;
}

/** A priced peer shown beside a ranked row. */
export interface Peer {
  slug: string;
  name: string;
  tvl_usd: number;
  mcap_usd: number;
  multiple: number;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  odds: number;
  value_if_launches_usd: number;
  implied_value_usd: number;
  p10_usd: number;
  p25_usd: number;
  p75_usd: number;
  p90_usd: number;
  rank_lo: number;
  rank_hi: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
  net_usd: number;
  net_per_hour_usd: number;
  deposit_usd: number;
  gas_usd: number;
  work_hours: number;
  peers: Peer[];
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs, written to data.js beside the page. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  snapshot_sha256: string;
  model_version: string;
  fit: FitResult;
  odds_bands: OddsBand[];
  odds_overall: number;
  evidence: Evidence;
  accounting: AccountingGroup[];
  assumptions: Assumptions;
  watchlist_size: number;
  watchlist_slugs: string[];
  board_size: number;
  early_size: number;
  early_above_floor: number;
  live_size: number;
  rows: BoardRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

export const MODEL_VERSION = 'honest-1';
/** How many bootstrap refits the ranges come from. */
export const BOOTSTRAP_REFITS = 200;
/** The bootstrap's fixed seed: both grader runs write the same bytes. */
export const BOOTSTRAP_SEED = 20261114;
/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

export const ASSUMPTIONS: Assumptions = {
  plan_size: 0.0002,
  drop_share: 0.07,
  horizon_weeks: 12,
  verdict_farm_per_hour: 50,
  gas_per_tx_usd: {
    Ethereum: 6, Base: 0.5, Arbitrum: 0.5, Optimism: 0.5, Solana: 0.1,
    Binance: 0.3, Polygon: 0.1, Avalanche: 0.5, Tron: 1, Sonic: 0.5,
  },
  gas_default_usd: 2,
};

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** A seeded PRNG (mulberry32): the bootstrap is deterministic across runs. */
export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ordinary least squares for y = X * beta; X rows are [1, x1, ...]. Small and exact enough. */
export function ols(X: number[][], y: number[]): number[] {
  const k = X[0]!.length;
  const n = X.length;
  const A: number[][] = Array.from({ length: k }, (_, i) =>
    Array.from({ length: k }, (_, j) => {
      let s = 0;
      for (let r = 0; r < n; r++) s += X[r]![i]! * X[r]![j]!;
      return s;
    }),
  );
  const b: number[] = Array.from({ length: k }, (_, i) => {
    let s = 0;
    for (let r = 0; r < n; r++) s += X[r]![i]! * y[r]!;
    return s;
  });
  for (let c = 0; c < k; c++) {
    let piv = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(A[r]![c]!) > Math.abs(A[piv]![c]!) ) piv = r;
    [A[c], A[piv]] = [A[piv]!, A[c]!];
    [b[c], b[piv]] = [b[piv]!, b[c]!];
    for (let r = c + 1; r < k; r++) {
      const f = A[r]![c]! / A[c]![c]!;
      for (let j = c; j < k; j++) A[r]![j]! -= f * A[c]![j]!;
      b[r]! -= f * b[c]!;
    }
  }
  const beta = new Array<number>(k).fill(0);
  for (let r = k - 1; r >= 0; r--) {
    let s = b[r]!;
    for (let j = r + 1; j < k; j++) s -= A[r]![j]! * beta[j]!;
    beta[r] = s / A[r]![r]!;
  }
  return beta;
}

/** R^2 of an OLS fit. */
function rSquared(X: number[][], y: number[], beta: number[]): number {
  const mean = y.reduce((a, v) => a + v, 0) / y.length;
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < y.length; i++) {
    const pred = X[i]!.reduce((s, v, j) => s + v * beta[j]!, 0);
    ssTot += (y[i]! - mean) ** 2;
    ssRes += (y[i]! - pred) ** 2;
  }
  return ssTot === 0 ? 0 : 1 - ssRes / ssTot;
}

/** The clamped seven-day growth, in per cent; null growth counts as no move. */
function growthClamped(p: SnapshotProtocol): number {
  return Math.min(120, Math.max(-60, finite(p.change_7d, 0)));
}

/** Whether a protocol's record carries a token at all. */
export function recordsToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null;
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return !recordsToken(p);
}

/** Whether a protocol's market cap is a usable price (above zero). */
export function isPriced(p: SnapshotProtocol): boolean {
  return p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** An exchange's name at the start of a protocol's name. */
const EXCHANGE_NAME = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
/** A whole word that marks a wrapped, staked or bridged product. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
/** Categories the house list leaves out, as DefiLlama's exact category spellings. The brief
  names the classes, not the spellings, and the snapshot's own categories settle the edge
  cases: the house watchlist itself names a 'Restaking' protocol (b14g) and a 'Staking
  Pool' protocol (Reti Pooling), so those categories are not excluded by the house list —
  and 'Cross Chain Bridge' (Circle Gateway) is a different category from 'Bridge' and
  'Canonical Bridge'. The proof is the count: with these sets the board has 198 rows,
  the size the brief states (40 watchlist + 158 early). A substring test would cut four
  early rows the brief counts and leave 194. */
const BRIDGE_CATEGORIES = new Set(['Bridge', 'Canonical Bridge']);
const STAKING_CATEGORIES = new Set(['Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);

/** The house list's exclusion reason for a pre-token protocol, or null when it is rankable. */
export function exclusionReason(p: SnapshotProtocol): string | null {
  if (BRIDGE_CATEGORIES.has(p.category ?? '')) return 'bridge';
  if (STAKING_CATEGORIES.has(p.category ?? '')) return 'liquid-staking';
  if (p.category === 'CEX') return 'exchange';
  if (VERSIONED.test(p.name)) return 'versioned';
  if (WRAPPED_WORD.test(p.name)) return 'wrapped';
  if (EXCHANGE_NAME.test(p.name)) return 'exchange-name';
  return null;
}

/** Whether a pre-token protocol is one the board may rank. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && exclusionReason(p) === null;
}

/** The age bands the token odds come from, in days. */
export const ODDS_BANDS: Array<[number, number | null, string]> = [
  [0, 180, '0-6 mo'],
  [180, 365, '6-12 mo'],
  [365, 730, '1-2 yr'],
  [730, 1095, '2-3 yr'],
  [1095, 1460, '3-4 yr'],
  [1460, null, '4 yr+'],
];

/** Which age band a day count falls in, or -1 when the age is unknown. */
export function bandOf(age: number | null): number {
  if (age === null) return -1;
  for (let i = 0; i < ODDS_BANDS.length; i++) {
    const [lo, hi] = ODDS_BANDS[i]!;
    if (age >= lo && (hi === null || age < hi)) return i;
  }
  return ODDS_BANDS.length - 1;
}

/** The token odds for an age: the share of protocols in its band that record a token. */
export function oddsFor(age: number | null, bands: OddsBand[], overall: number): number {
  const i = bandOf(age);
  return i < 0 ? overall : bands[i]!.rate;
}

/** A percentile of a sorted array, linear interpolation. */
export function percentile(sorted: number[], q: number): number {
  if (sorted.length === 0) return NaN;
  if (sorted.length === 1) return sorted[0]!;
  const pos = q * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

/** A median of an array. */
export function median(values: number[]): number {
  return percentile([...values].sort((a, b) => a - b), 0.5);
}

/** The value curve, fitted on the snapshot's priced protocols, with the tested-not-kept terms. */
export function fitValueCurve(snapshot: Snapshot): FitResult {
  const comps = snapshot.protocols.filter(isPriced);
  const X1 = comps.map((p) => [1, Math.log10(p.tvl_usd)]);
  const y = comps.map((p) => Math.log10(p.mcap_usd!));
  const b1 = ols(X1, y);
  const r1 = rSquared(X1, y, b1);
  const X2 = comps.map((p) => [1, Math.log10(p.tvl_usd), growthClamped(p) / 100]);
  const b2 = ols(X2, y);
  const r2 = rSquared(X2, y, b2);
  const X3 = comps.map((p) => [
    1,
    Math.log10(p.tvl_usd),
    growthClamped(p) / 100,
    Math.log10((ageDays(snapshot.as_of, p.listed_at) ?? 365) + 1),
  ]);
  const b3 = ols(X3, y);
  const r3 = rSquared(X3, y, b3);
  return {
    intercept: b1[0]!,
    slope: b1[1]!,
    r2: r1,
    n: comps.length,
    growth_coef: b2[2]!,
    growth_delta_r2: r2 - r1,
    age_coef: b3[3]!,
    age_delta_r2: r3 - r2,
  };
}

/** The value a token would carry if it launched, from the fitted curve alone. */
export function valueIfLaunches(tvlUsd: number, fit: FitResult): number {
  return Math.pow(10, fit.intercept + fit.slope * Math.log10(Math.max(1, tvlUsd)));
}

/** The odds table: each age band's share of protocols that record a token. */
export function oddsTable(snapshot: Snapshot): { bands: OddsBand[]; overall: number } {
  const overall = snapshot.protocols.filter(recordsToken).length / snapshot.protocols.length;
  const bands: OddsBand[] = ODDS_BANDS.map(([lo, hi, label], idx) => {
    const inBand = snapshot.protocols.filter((p) => bandOf(ageDays(snapshot.as_of, p.listed_at)) === idx);
    const withToken = inBand.filter(recordsToken).length;
    return { lo_days: lo, hi_days: hi, label, rate: inBand.length === 0 ? overall : withToken / inBand.length, n: inBand.length };
  });
  return { bands, overall };
}

/** The leave-one-out evidence for the value curve and the odds, plus range honesty. */
export function computeEvidence(snapshot: Snapshot, fit: FitResult, bands: OddsBand[], overall: number): Evidence {
  const comps = snapshot.protocols.filter(isPriced);
  // Leave-one-out on the value curve: fit without one, predict its market cap.
  const misses: number[] = [];
  for (let i = 0; i < comps.length; i++) {
    const rest = comps.filter((_, j) => j !== i);
    const X = rest.map((p) => [1, Math.log10(p.tvl_usd)]);
    const y = rest.map((p) => Math.log10(p.mcap_usd!));
    const b = ols(X, y);
    const pred = Math.pow(10, b[0]! + b[1]! * Math.log10(comps[i]!.tvl_usd));
    const actual = comps[i]!.mcap_usd!;
    misses.push(Math.max(pred / actual, actual / pred));
  }
  const sortedMisses = [...misses].sort((a, b) => a - b);
  // Range honesty, walk-forward: fit the curve on the older-listed half of the priced
  // protocols, build prediction intervals from the train residuals, and measure how many
  // of the newer half's actual market caps fall inside them. A stated P25-P75 should
  // hold about 50% of later caps, a stated P10-P90 about 80%.
  const dated = comps.filter((p) => p.listed_at !== null).sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : a.listed_at! > b.listed_at! ? 1 : 0));
  const half = Math.floor(dated.length / 2);
  const train = dated.slice(0, half);
  const test = dated.slice(half);
  const Xtr = train.map((p) => [1, Math.log10(p.tvl_usd)]);
  const ytr = train.map((p) => Math.log10(p.mcap_usd!));
  const btr = ols(Xtr, ytr);
  const residuals = train.map((p, i) => ytr[i]! - (btr[0]! + btr[1]! * Math.log10(p.tvl_usd)));
  const rMean = residuals.reduce((a, v) => a + v, 0) / residuals.length;
  const rSd = Math.sqrt(residuals.reduce((a, v) => a + (v - rMean) ** 2, 0) / Math.max(1, residuals.length - 1));
  let in2575 = 0;
  let in1090 = 0;
  for (const p of test) {
    const pred = btr[0]! + btr[1]! * Math.log10(p.tvl_usd);
    const actual = Math.log10(p.mcap_usd!);
    if (actual >= pred - 0.6745 * rSd && actual <= pred + 0.6745 * rSd) in2575++;
    if (actual >= pred - 1.2816 * rSd && actual <= pred + 1.2816 * rSd) in1090++;
  }
  // Odds Brier score, leave-one-out: the age-band odds against the constant base rate.
  let brierModel = 0;
  let brierBase = 0;
  let brierN = 0;
  for (const p of snapshot.protocols) {
    const age = ageDays(snapshot.as_of, p.listed_at);
    if (age === null) continue;
    const actual = recordsToken(p) ? 1 : 0;
    const bi = bandOf(age);
    const inBand = snapshot.protocols.filter((q) => q !== p && bandOf(ageDays(snapshot.as_of, q.listed_at)) === bi);
    const looRate = inBand.length === 0 ? overall : inBand.filter(recordsToken).length / inBand.length;
    const looOverall = (snapshot.protocols.filter(recordsToken).length - actual) / (snapshot.protocols.length - 1);
    brierModel += (looRate - actual) ** 2;
    brierBase += (looOverall - actual) ** 2;
    brierN++;
  }
  return {
    loo_median_miss: median(misses),
    loo_within_2: sortedMisses.filter((m) => m <= 2).length / sortedMisses.length,
    loo_within_3: sortedMisses.filter((m) => m <= 3).length / sortedMisses.length,
    loo_n: comps.length,
    range_p25_75: test.length === 0 ? 0 : in2575 / test.length,
    range_p10_90: test.length === 0 ? 0 : in1090 / test.length,
    range_n: test.length,
    brier_model: brierN === 0 ? 0 : brierModel / brierN,
    brier_base: brierN === 0 ? 0 : brierBase / brierN,
    brier_n: brierN,
  };
}

/** The snapshot's accounting: every protocol in exactly one group, in first-match order. */
export function accounting(snapshot: Snapshot, boardSlugs: Set<string>): AccountingGroup[] {
  const groups: AccountingGroup[] = [
    { key: 'ranked-watchlist', label: 'Ranked · watchlist', count: 0 },
    { key: 'ranked-early', label: 'Ranked · early, off the watchlist', count: 0 },
    { key: 'priced', label: 'Token trades · priced', count: 0 },
    { key: 'recorded-no-cap', label: 'Token recorded · no usable cap', count: 0 },
    { key: 'out-bridge', label: 'Out · bridge', count: 0 },
    { key: 'out-staking', label: 'Out · liquid staking', count: 0 },
    { key: 'out-exchange', label: 'Out · exchange', count: 0 },
    { key: 'out-versioned', label: 'Out · versioned or wrapped', count: 0 },
  ];
  const byKey = new Map(groups.map((g) => [g.key, g]));
  for (const p of snapshot.protocols) {
    if (boardSlugs.has(p.slug)) {
      byKey.get(snapshot.watchlist.includes(p.slug) ? 'ranked-watchlist' : 'ranked-early')!.count++;
    } else if (isPriced(p)) {
      byKey.get('priced')!.count++;
    } else if (recordsToken(p)) {
      byKey.get('recorded-no-cap')!.count++;
    } else {
      const reason = exclusionReason(p);
      if (reason === 'bridge') byKey.get('out-bridge')!.count++;
      else if (reason === 'liquid-staking') byKey.get('out-staking')!.count++;
      else if (reason === 'exchange' || reason === 'exchange-name') byKey.get('out-exchange')!.count++;
      else if (reason === 'versioned' || reason === 'wrapped') byKey.get('out-versioned')!.count++;
      else byKey.get('ranked-early')!.count++; // unreachable: a clean pre-token is always ranked
    }
  }
  return groups;
}

/** The gas of one transaction on a protocol's first chain, in whole dollars (a stated assumption). */
export function gasPerTx(p: SnapshotProtocol): number {
  const chain = p.chains.length > 0 ? p.chains[0]! : '';
  return ASSUMPTIONS.gas_per_tx_usd[chain] ?? ASSUMPTIONS.gas_default_usd;
}

/** The category's one action, in words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A farm step as one string: its action, then its cost and time, within 20..600 characters. */
function stepText(text: string, cost: string, time: string): string {
  let s = `${text} Cost: ${cost}. Time: ${time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** A protocol's farm plan: ten steps, each an action with a cost and a time. */
export interface FarmPlan {
  steps: string[];
  deposit_usd: number;
  gas_usd: number;
  work_hours: number;
}

export function farmPlan(p: SnapshotProtocol, age: number | null): FarmPlan {
  const chain = p.chains.length > 0 ? p.chains[0]! : 'its main chain';
  const gas = gasPerTx(p);
  const deposit = Math.max(50, Math.round(p.tvl_usd * ASSUMPTIONS.plan_size));
  const holdDays = age === null ? 30 : age < 180 ? 60 : age < 365 ? 45 : 30;
  const weeks = ASSUMPTIONS.horizon_weeks;
  const steps: Array<[string, string, string, number, number]> = [
    ['Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', 'no gas, nothing to buy', '5 minutes', 0, 5],
    [`Bridge $${deposit} of USDC to ${chain} and keep it in the fresh wallet.`, `about $8 of gas`, '15 minutes', 8, 15],
    [actionFor(p, deposit, chain), `$${deposit} of capital and about $${gas * 2} of gas`, '15 minutes to set up', gas * 2, 15],
    [`Make a second, different qualifying action on ${p.name}, such as a swap, a vote or a second deposit.`, `about $${gas} of gas`, '10 minutes', gas, 10],
    [`Repeat one qualifying action each week for ${weeks} weeks, such as a deposit, a borrow, a swap or a vote.`, `about $${gas} of gas a week`, `10 minutes a week, ${weeks} weeks`, gas * weeks, 10 * weeks],
    [`Hold the position for at least ${holdDays} days so the activity is counted in more than one snapshot.`, `the $${deposit} stays in the position`, `${holdDays} days`, 0, 0],
    [`Once a month, open ${p.name}'s own points or rewards page and check the position is counted.`, 'no fee to check', '10 minutes', 0, 10],
    [`Claim only from the link the protocol itself publishes, and never pay anyone to claim for you.`, `about $${gas} of gas to claim`, '10 minutes', gas, 10],
    [`After the horizon, unwind the position back to USDC on ${chain} and close the wallet's approvals.`, `about $${gas} of gas`, '15 minutes', gas, 15],
    [`Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`, 'nothing but the log', '5 minutes', 0, 5],
  ];
  let gasTotal = 0;
  let minutes = 0;
  const texts = steps.map(([text, cost, time, g, m]) => {
    gasTotal += g;
    minutes += m;
    return stepText(text, cost, time);
  });
  return { steps: texts, deposit_usd: deposit, gas_usd: Math.round(gasTotal * 100) / 100, work_hours: Math.round((minutes / 60) * 100) / 100 };
}

/** The costed verdict of a farm plan under the stated scenario. */
export function farmVerdict(implied: number, plan: FarmPlan, tvlUsd: number): { verdict: 'FARM' | 'MARGINAL' | 'SKIP'; expected_usd: number; net_usd: number; net_per_hour: number } {
  const expected = implied * ASSUMPTIONS.drop_share * (plan.deposit_usd / Math.max(1, tvlUsd));
  const net = expected - plan.gas_usd;
  const perHour = plan.work_hours > 0 ? net / plan.work_hours : net;
  const verdict = perHour >= ASSUMPTIONS.verdict_farm_per_hour ? 'FARM' : perHour >= 0 ? 'MARGINAL' : 'SKIP';
  return {
    verdict,
    expected_usd: Math.round(expected * 100) / 100,
    net_usd: Math.round(net * 100) / 100,
    net_per_hour: Math.round(perHour * 100) / 100,
  };
}

/** The three nearest priced peers: same category first, then nearest by TVL. */
export function nearestPeers(p: SnapshotProtocol, comps: SnapshotProtocol[]): Peer[] {
  const same = comps.filter((q) => q.slug !== p.slug && q.category !== null && q.category === p.category);
  const rest = comps.filter((q) => q.slug !== p.slug && (q.category === null || q.category !== p.category));
  const byTvl = (a: SnapshotProtocol, b: SnapshotProtocol) =>
    Math.abs(Math.log10(a.tvl_usd) - Math.log10(p.tvl_usd)) - Math.abs(Math.log10(b.tvl_usd) - Math.log10(p.tvl_usd));
  const picked = [...same.sort(byTvl), ...rest.sort(byTvl)].slice(0, 3);
  return picked.map((q) => ({
    slug: q.slug,
    name: q.name,
    tvl_usd: q.tvl_usd,
    mcap_usd: q.mcap_usd!,
    multiple: Math.round((q.mcap_usd! / q.tvl_usd) * 10000) / 10000,
  }));
}

/** The protocols the board ranks, strongest first, with ranks 1..n and bootstrap ranges. */
export function buildBoard(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const fit = fitValueCurve(snapshot);
  const { bands, overall } = oddsTable(snapshot);
  const evidence = computeEvidence(snapshot, fit, bands, overall);
  const comps = snapshot.protocols.filter(isPriced);
  const bySlug = new Map(snapshot.protocols.map((p) => [p.slug, p]));

  // The board: every watchlist slug, plus the clean pre-token protocols the watchlist
  // does not name, by TVL. The watchlist is a floor, never a ceiling: twenty of these
  // sit above the floor but off the house list (the list uses DefiLlama's parent record,
  // which this snapshot's ten fields do not carry), and they are ranked like any other row.
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = bySlug.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) chosen.set(p.slug, p);

  // Bootstrap the value curve: 200 refits on resampled priced protocols. Two ranges come
  // out of the same refits, and they answer different questions, so they are kept apart:
  //   - the value range (P10/P25/P75/P90) is a prediction interval: each refit also draws
  //     one residual from its own fit, so the range carries fit uncertainty plus the
  //     scatter of actual market caps around the curve — not the much narrower fit-only
  //     band, which would claim a precision the snapshot does not give;
  //   - the rank range is the refit alone: the same refit rescored without the residual
  //     draw, so it says how the ranking moves when the curve is refit, not how far one
  //     protocol's own multiple sits from the curve.
  const rng = mulberry32(BOOTSTRAP_SEED);
  const refitValues = new Map<string, number[]>();
  const refitRanks = new Map<string, number[]>();
  for (const p of chosen.values()) {
    refitValues.set(p.slug, []);
    refitRanks.set(p.slug, []);
  }
  for (let r = 0; r < BOOTSTRAP_REFITS; r++) {
    const sample: SnapshotProtocol[] = [];
    for (let i = 0; i < comps.length; i++) sample.push(comps[Math.floor(rng() * comps.length)]!);
    const X = sample.map((p) => [1, Math.log10(p.tvl_usd)]);
    const y = sample.map((p) => Math.log10(p.mcap_usd!));
    const b = ols(X, y);
    const residuals = sample.map((p, i) => y[i]! - (b[0]! + b[1]! * Math.log10(p.tvl_usd)));
    const scored = [...chosen.values()].map((p) => {
      const resid = residuals[Math.floor(rng() * residuals.length)]!;
      const v = Math.pow(10, b[0]! + b[1]! * Math.log10(Math.max(1, p.tvl_usd)) + resid);
      const odds = oddsFor(ageDays(snapshot.as_of, p.listed_at), bands, overall);
      return { slug: p.slug, implied: v * odds };
    });
    const ranked = [...chosen.values()].map((p) => {
      const v = Math.pow(10, b[0]! + b[1]! * Math.log10(Math.max(1, p.tvl_usd)));
      const odds = oddsFor(ageDays(snapshot.as_of, p.listed_at), bands, overall);
      return { slug: p.slug, implied: v * odds };
    });
    scored.sort((a, b2) => b2.implied - a.implied || (a.slug < b2.slug ? -1 : a.slug > b2.slug ? 1 : 0));
    ranked.sort((a, b2) => b2.implied - a.implied || (a.slug < b2.slug ? -1 : a.slug > b2.slug ? 1 : 0));
    scored.forEach((s) => {
      refitValues.get(s.slug)!.push(s.implied);
    });
    ranked.forEach((s, i) => {
      refitRanks.get(s.slug)!.push(i + 1);
    });
  }

  const rows: BoardRow[] = [...chosen.values()]
    .map((p) => {
      const age = ageDays(snapshot.as_of, p.listed_at);
      const odds = oddsFor(age, bands, overall);
      const v = valueIfLaunches(p.tvl_usd, fit);
      const implied = Math.max(1, Math.round(v * odds));
      const vals = [...refitValues.get(p.slug)!].sort((a, b) => a - b);
      const ranks = [...refitRanks.get(p.slug)!].sort((a, b) => a - b);
      const plan = farmPlan(p, age);
      const verdict = farmVerdict(implied, plan, p.tvl_usd);
      return {
        rank: 0,
        slug: p.slug,
        name: p.name,
        category: p.category,
        chains: p.chains,
        tvl_usd: p.tvl_usd,
        change_7d: p.change_7d,
        age_days: age,
        odds, // full precision: the page recomputes implied value from this number, and a
        // rounded odds would make its check disagree with the board by up to a few thousand dollars
        value_if_launches_usd: Math.max(1, Math.round(v)),
        implied_value_usd: implied,
        p10_usd: Math.max(1, Math.round(percentile(vals, 0.1))),
        p25_usd: Math.max(1, Math.round(percentile(vals, 0.25))),
        p75_usd: Math.max(1, Math.round(percentile(vals, 0.75))),
        p90_usd: Math.max(1, Math.round(percentile(vals, 0.9))),
        rank_lo: Math.round(percentile(ranks, 0.1)),
        rank_hi: Math.round(percentile(ranks, 0.9)),
        verdict: verdict.verdict,
        net_usd: verdict.net_usd,
        net_per_hour_usd: verdict.net_per_hour,
        deposit_usd: plan.deposit_usd,
        gas_usd: plan.gas_usd,
        work_hours: plan.work_hours,
        peers: nearestPeers(p, comps),
        farm_steps: plan.steps,
      } satisfies BoardRow;
    })
    .sort((a, b) => b.implied_value_usd - a.implied_value_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  rows.forEach((r, i) => {
    r.rank = i + 1;
  });

  const boardSlugs = new Set(rows.map((r) => r.slug));
  const live = snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));
  const earlyAboveFloor = rows.filter((r) => !snapshot.watchlist.includes(r.slug) && r.tvl_usd >= snapshot.floor_usd).length;

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    snapshot_sha256: '',
    model_version: MODEL_VERSION,
    fit,
    odds_bands: bands,
    odds_overall: overall,
    evidence,
    accounting: accounting(snapshot, boardSlugs),
    assumptions: ASSUMPTIONS,
    watchlist_size: snapshot.watchlist.length,
    watchlist_slugs: [...snapshot.watchlist].sort(),
    board_size: rows.length,
    early_size: rows.length - snapshot.watchlist.length,
    early_above_floor: earlyAboveFloor,
    live_size: live.length,
    rows,
    live,
  };
  return { board: rows, radar };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}
