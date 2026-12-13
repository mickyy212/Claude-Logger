// Offline replay of the LIVE estimate (the box's second line once a reply is running). No logger change, no usage:
// it re-runs candidate versions of UsageModel.live on logged rows and grades them like score.js.
//   node logger/live-replay.js            scorecard on trusted rows that had a live estimate
//   node logger/live-replay.js --rows     also list the rows where the variants disagree most
// Each row is replayed with the steps the logger had seen when it kept its live estimate (live_steps: the first tool
// call, else the last light poll), and its own-rows data comes from OTHER chats only (leave-one-chat-out), so no row
// helps grade itself. Caveat: LIVE_PRIORS were fitted on 41 rows of 12 Dec that are in this set (mildly optimistic
// for every variant alike). Interval score as score.js (80% range, alpha 0.2, ±0.05 reading tolerance).
const fs = require('fs'), path = require('path');
const M = require('./usage-model.js');
const DIR = path.join(__dirname, '..', 'browser-calibration');
const L = fs.readFileSync(path.join(DIR, 'logger.csv'), 'utf8').trim().split(/\r?\n/);
const H = L[0].split(','), rows = L.slice(1).map(l => { const v = l.split(','); return Object.fromEntries(H.map((k, i) => [k, v[i] ?? ''])); });
const TOL = 0.05, ALPHA = 0.2;
const iscore = (a, x) => (x.hi - x.lo) + (2 / ALPHA) * (Math.max(0, x.lo - a) + Math.max(0, a - x.hi));
const inR = (a, x) => a >= x.lo - TOL && a <= x.hi + TOL;
const pct = (s, p) => { if (!s.length) return null; const i = (s.length - 1) * p, a = Math.floor(i), b = Math.ceil(i); return s[a] + (s[b] - s[a]) * (i - a); };
const r2 = x => +x.toFixed(2);

const T = rows.filter(M.trusted);
const GO = M.chatKinds(rows);
const HEAVY = new Set(['build', 'motion', 'artifact', 'code', 'goahead']);  // kinds whose tool turns run long
const group = r => HEAVY.has((GO.get(r) || {}).kind) ? 'heavy' : 'light';
const band = k => k >= 8 ? 8 : k >= 4 ? 4 : k >= 3 ? 3 : k >= 2 ? 2 : 1;
const K = M.K;

// One parametrised live estimate. o: {lo2: band-2 prior low, qlo/qhi: percentiles for tool bands, byKind: own rows of
// the same kind group count double-weighted, sendTop: range top never below the send-time estimate's top}.
function live(r, own, o) {
  const k = +r.live_steps || 1, b = band(k), P = { ...M.LIVE_PRIORS }; if (o.lo2 != null) P[2] = [P[2][0], o.lo2, P[2][2]];
  const qlo = b === 1 ? 0.2 : o.qlo, qhi = b === 1 ? 0.8 : o.qhi;
  let pool = own.filter(x => (b === 1 ? +x.steps_est === 1 : +x.steps_est >= b));
  if (o.byKind && b > 1) { const same = pool.filter(x => group(x) === group(r)); if (same.length >= 3) pool = same; }
  const c = pool.map(x => +x.cost).sort((x, y) => x - y), n = c.length, w = n / (n + K);
  const mix = (prior, p) => n ? (1 - w) * prior + w * pct(c, p) : prior;
  // widen the prior's own range to the chosen percentiles (priors were 20th/80th): scale the gap from the median
  const sc = (qhi - 0.5) / 0.3, Plo = P[b][0] - (P[b][0] - P[b][1]) * (b === 1 ? 1 : sc), Phi = P[b][0] + (P[b][2] - P[b][0]) * (b === 1 ? 1 : sc);
  let est = mix(P[b][0], 0.5), lo = mix(Math.max(0, Plo), qlo), hi = mix(Phi, qhi);
  if (o.sendTop && b > 1 && r.est_hi !== '') hi = Math.max(hi, +r.est_hi);
  lo = Math.max(0, Math.min(lo, est - 0.05)); hi = Math.max(hi, est + 0.1);
  return { p: r2(est), lo: r2(lo), hi: r2(hi) };
}
const V = {
  'logged (what the box showed)':      r => r.live_pct === '' ? null : { p: +r.live_pct, lo: +r.live_lo, hi: +r.live_hi },
  'A  current live(), replayed':        (r, own) => live(r, own, { qlo: 0.2, qhi: 0.8 }),
  'B  A + band-2 low end 0.1':          (r, own) => live(r, own, { qlo: 0.2, qhi: 0.8, lo2: 0.1 }),
  'C  B + 10th–90th pct on tool turns': (r, own) => live(r, own, { qlo: 0.1, qhi: 0.9, lo2: 0.1 }),
  'D  C + own rows of same kind group': (r, own) => live(r, own, { qlo: 0.1, qhi: 0.9, lo2: 0.1, byKind: 1 }),
  'E  D + top ≥ send-time top':         (r, own) => live(r, own, { qlo: 0.1, qhi: 0.9, lo2: 0.1, byKind: 1, sendTop: 1 }),
  'baseline: median (other chats)':     (r, own) => { const c = own.map(x => +x.cost).sort((a, b) => a - b); return { p: pct(c, 0.5), lo: pct(c, 0.1), hi: pct(c, 0.9) }; },
};

const G = T.filter(r => r.live_kind !== '');
const out = {}, per = {};
for (const [name, f] of Object.entries(V)) {
  const g = G.map(r => ({ r, a: +r.cost, x: f(r, T.filter(x => x.chat !== r.chat)) })).filter(z => z.x);
  const tool = g.filter(z => z.r.live_kind === 'tool'), tot = g.reduce((s, z) => s + z.a, 0);
  const S = z => z.reduce((s, y) => s + iscore(y.a, y.x), 0) / (z.length || 1);
  out[name] = { n: g.length, in_range_pct: Math.round(g.filter(z => inR(z.a, z.x)).length / g.length * 100),
    width: r2(g.reduce((s, z) => s + z.x.hi - z.x.lo, 0) / g.length), interval_score: r2(S(g)),
    tool_n: tool.length, tool_in_range_pct: Math.round(tool.filter(z => inR(z.a, z.x)).length / (tool.length || 1) * 100), tool_score: r2(S(tool)),
    usage_above_range_pct: Math.round(g.reduce((s, z) => s + Math.max(0, z.a - z.x.hi - TOL), 0) / tot * 100) };
  per[name] = g;
}
console.log(`LIVE replay: ${G.length} trusted rows with a live estimate (${G.filter(r => r.live_kind === 'tool').length} tool, ${G.filter(r => r.live_kind === 'light').length} light), ${new Set(G.map(r => r.chat)).size} chats`);
console.log('  variant                               n  in range  width  int.score | tool turns: n  in range  score | usage above range');
for (const [k, c] of Object.entries(out)) console.log(`  ${k.padEnd(36)} ${String(c.n).padStart(3)}  ${String(c.in_range_pct).padStart(6)}%  ${c.width.toFixed(2).padStart(5)}  ${c.interval_score.toFixed(2).padStart(8)} | ${String(c.tool_n).padStart(13)}  ${String(c.tool_in_range_pct).padStart(6)}%  ${c.tool_score.toFixed(2).padStart(5)} | ${String(c.usage_above_range_pct).padStart(5)}%`);
const base = out['baseline: median (other chats)'].interval_score;
const best = Object.entries(out).filter(([k]) => !k.startsWith('baseline')).sort((a, b) => a[1].interval_score - b[1].interval_score)[0];
console.log(`  best: ${best[0].trim()} ${best[1].interval_score} vs median baseline ${base}: ${best[1].interval_score < base ? 'BEATS it' : 'does not beat it'}`);
if (process.argv.includes('--rows')) for (const z of per[best[0]].filter(z => !inR(z.a, z.x))) console.log(`  miss ${z.r.id} steps ${z.r.live_steps}/${z.r.steps_est} cost ${z.a} range ${z.x.lo}–${z.x.hi}`);
fs.writeFileSync(path.join(DIR, 'live-replay.json'), JSON.stringify({ made: new Date().toISOString(), rows: G.length, variants: out }, null, 1) + '\n');
