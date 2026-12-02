// Token Radar, model honest-1 (Node 22, standard library only).
//
// The program reads the sealed snapshot from /input/snapshot.json (or --input <file|dir>),
// scores every pre-token protocol with the model in lib/model.ts, writes the ranked board to
// /output/board.json, and copies this repository's dashboard/ and screenshots/ to /output.
// Last, it writes /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library. The run is deterministic: the same snapshot bytes give the same bytes out.
//
// The dashboard is a static page, no framework and no network: dashboard/index.html,
// dashboard/app.css and dashboard/app.js read /output/data.js, which this program writes from
// the same board. Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../kit/input/snapshot.json

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildBoard, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps (reference/gate.json): the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const inputBytes = readFileSync(inputFile);
const snapshotSha = createHash('sha256').update(inputBytes).digest('hex');
const snapshot = parseSnapshot(inputBytes.toString('utf8'));
const { board, radar } = buildBoard(snapshot);
radar.snapshot_sha256 = snapshotSha;
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}
const accounted = radar.accounting.reduce((n, g) => n + g.count, 0);
if (accounted !== snapshot.protocols.length) {
  process.stderr.write(`token radar: accounting covers ${accounted} of ${snapshot.protocols.length} protocols: a group is missing\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

const verdicts = { FARM: 0, MARGINAL: 0, SKIP: 0 };
for (const r of board) verdicts[r.verdict]++;
const fit = radar.fit;
const ev = radar.evidence;
process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: fit log10(mcap) = ${fit.intercept.toFixed(4)} + ${fit.slope.toFixed(4)}*log10(tvl), R2 ${fit.r2.toFixed(4)}, n=${fit.n}; ` +
    `growth coef ${fit.growth_coef.toFixed(2)} (dR2 ${fit.growth_delta_r2.toFixed(3)}, not kept); age coef ${fit.age_coef.toFixed(2)} (dR2 ${fit.age_delta_r2.toFixed(3)}, not kept)\n` +
    `token radar: LOO median miss x${ev.loo_median_miss.toFixed(2)}, within x3 ${(ev.loo_within_3 * 100).toFixed(1)}%; ` +
    `range honesty P25-75 ${(ev.range_p25_75 * 100).toFixed(1)}% (stated 50%), P10-90 ${(ev.range_p10_90 * 100).toFixed(1)}% (stated 80%); ` +
    `odds Brier ${ev.brier_model.toFixed(3)} vs base ${ev.brier_base.toFixed(3)}\n` +
    `token radar: accounting ${radar.accounting.map((g) => `${g.label} ${g.count}`).join(', ')} = ${accounted}\n` +
    `token radar: verdicts FARM ${verdicts.FARM} / MARGINAL ${verdicts.MARGINAL} / SKIP ${verdicts.SKIP}; snapshot sha256 ${snapshotSha.slice(0, 8)}\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')}, ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n`,
);
