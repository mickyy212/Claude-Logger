// Grade the predictor on real logged prompts (logger.csv), then refit it on them.
//   node logger/score.js
// The logger keeps no prompt text, so each turn is predicted only from what is known BEFORE the reply:
// first turn or follow-up, chat size (ctx_k) and the fixed keyword groups (verbs).
// OLD = the predictor's numbers before this refit. NEW = numbers fitted on the logger rows; each row is graded
// by a fit made WITHOUT that row's whole chat (leave-one-chat-out, Maude fix 6: other turns of the same chat
// can't teach the fit about it), so the NEW score is not graded on its own answers.
// SCORECARD (Maude fix 2): every model next to simple baselines (always the median, same as the last turn in
// the chat, a fixed 0–0.45 guess), scored on in-range %, average range width, interval score (charges for width
// and for misses; lower is better) and the share of usage that landed above the range. Writes scorecard.json.
// Readings are rounded to 0.1, so a turn counts as in range when it is within 0.05 of the range.
// Writes browser-calibration/logger-scored.csv and logger-fit.json (the NEW numbers for meter/predict.js).
const fs = require('fs'), path = require('path');
const P = require('../meter/predict.js');
const DIR = path.join(__dirname, '..', 'browser-calibration');
const L = fs.readFileSync(path.join(DIR, 'logger.csv'), 'utf8').trim().split(/\r?\n/);
const H = L[0].split(','), rows = L.slice(1).map(l => { const v = l.split(','); return Object.fromEntries(H.map((k, i) => [k, v[i] ?? ''])); });
const TOL = 0.05;
const med = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]; };

// What kind of turn it is, from the keyword groups alone (no prompt text). v2 (2026-12-13): a 1–4 word reply after
// a task in the same chat is a 'goahead' (logger/usage-model.js chatKinds), fitted as its own kind.
const GO = require('./usage-model.js').chatKinds(rows);
function kind(r) {
  if ((GO.get(r) || {}).kind === 'goahead') return 'goahead';
  const v = new Set(r.verbs.split(' ').filter(Boolean)), first = r.turn === '1';
  if (v.has('build') || v.has('film')) return v.has('film') ? 'motion' : 'build';
  if (v.has('artifact')) return 'artifact';
  if (v.has('web')) return 'web';
  if (v.has('code')) return 'code';
  if (v.has('repo') || v.has('resume')) return first ? 'repo_open' : 'read';
  if (v.has('recall')) return 'recall';
  return first ? 'short' : 'followup';
}
// OLD: the shipped predictor's numbers for that kind (repo_open had no type of its own: it read as 'read').
const OLDMAP = { repo_open: 'read', build: 'artifact' };
const OLD = JSON.parse(JSON.stringify(P.BROWSER_COSTS));
if (fs.existsSync(path.join(DIR, 'logger-fit.json'))) {  // OLD must be the numbers from BEFORE any logger refit
  const f = JSON.parse(fs.readFileSync(path.join(DIR, 'logger-fit.json'), 'utf8'));
  if (f.old) Object.assign(OLD, f.old);
}
function oldPred(r) {
  const c = OLD[OLDMAP[kind(r)] || kind(r)] || OLD.short;
  const spread = Math.max(0.15, c.hi - c.pct, c.pct - c.lo);
  const chat = r.turn !== '1' && +r.ctx_k > 40 ? 0.004 * (+r.ctx_k - 40) : 0;
  const p = c.pct + chat; return { p, lo: Math.max(0.05, p - spread), hi: p + spread };
}
// NEW: per-kind median of the logged costs, range = 10th–90th percentile (at least ±0.1), only when the kind
// has 3+ rows; otherwise fall back to OLD. Follow-ups may cost 0 (below the 0.1 reading step), so lo can be 0.
function fit(train) {
  const by = {};
  for (const r of train) (by[kind(r)] = by[kind(r)] || []).push(+r.cost);
  const out = {};
  for (const [k, a] of Object.entries(by)) if (a.length >= 3) {
    const m = med(a); out[k] = { n: a.length, pct: +m.toFixed(2), lo: +Math.max(0, Math.min(m - 0.1, q(a, 0.1))).toFixed(2), hi: +Math.max(m + 0.1, q(a, 0.9)).toFixed(2) };
  }
  return out;
}
function newPred(r, F) { const f = F[kind(r)]; return f ? { p: f.pct, lo: f.lo, hi: f.hi } : oldPred(r); }

// usable rows: a real cost, no 5h reset, not cut short (a cut turn's cost stops early)
// v2026-12-12: only TRUSTED rows (logger/usage-model.js: v0.1.2+, src=api, no other usage, whole reply) are graded
const UM = require('./usage-model.js');
const use = rows.filter(UM.trusted);
const inR = (a, x) => a >= x.lo - TOL && a <= x.hi + TOL;
const full = fit(use), out = [];
for (const r of use) {
  const o = oldPred(r), n = newPred(r, fit(use.filter(x => x.chat !== r.chat))), a = +r.cost;
  out.push({ id: r.id, kind: kind(r), turn: r.turn, ctx_k: r.ctx_k, actual: a,
    old_pred: +o.p.toFixed(2), old_lo: +o.lo.toFixed(2), old_hi: +o.hi.toFixed(2), old_in: inR(a, o) ? 1 : 0,
    new_pred: +n.p.toFixed(2), new_lo: +n.lo.toFixed(2), new_hi: +n.hi.toFixed(2), new_in: inR(a, n) ? 1 : 0 });
}
const cols = Object.keys(out[0]);
fs.writeFileSync(path.join(DIR, 'logger-scored.csv'), [cols.join(','), ...out.map(o => cols.map(c => o[c]).join(','))].join('\n') + '\n');
const prevOld = fs.existsSync(path.join(DIR, 'logger-fit.json')) ? JSON.parse(fs.readFileSync(path.join(DIR, 'logger-fit.json'), 'utf8')).old : null;
fs.writeFileSync(path.join(DIR, 'logger-fit.json'), JSON.stringify({ made: new Date().toISOString(), rows: use.length, tol: TOL, fit: full,
  old: prevOld || { followup: OLD.followup, short: OLD.short, read: OLD.read, artifact: OLD.artifact } }, null, 1) + '\n');
const pc = k => Math.round(out.filter(o => o[k]).length / out.length * 100);
const mae = k => (out.reduce((s, o) => s + Math.abs(o.actual - o[k]), 0) / out.length).toFixed(2);
{ const why = {}; rows.forEach(r => { const w = UM.whyNot(r); if (w) why[w] = (why[w] || 0) + 1; });
  console.log(`${out.length} trusted turns graded; left out: ${Object.entries(why).map(([k, n]) => `${n} ${k}`).join(', ')}`); }
console.log(`OLD numbers: ${pc('old_in')}% in range, average miss ±${mae('old_pred')}`);
console.log(`NEW numbers (leave-one-chat-out): ${pc('new_in')}% in range, average miss ±${mae('new_pred')}`);
console.log('fit:', JSON.stringify(full));
for (const k of [...new Set(out.map(o => o.kind))]) { const s = out.filter(o => o.kind === k);
  console.log(`  ${k.padEnd(9)} n=${s.length}  old ${s.filter(o => o.old_in).length}/${s.length}  new ${s.filter(o => o.new_in).length}/${s.length}  actual ${s.map(o => o.actual).join(' ')}`); }

// 5h → weekly rate over the longest stretch with no 5h reset (5h used ÷ weekly rise). Single weekly ticks are
// 0.1-step noise; over a long stretch the rounding error is ±0.1 weekly point on the whole rise.
{
  const R = rows.filter(r => r.w_before !== '' && r.before !== '' && r.after !== '').sort((a, b) => a.id.localeCompare(b.id));
  let best = null, s = 0;
  for (let i = 1; i <= R.length; i++) {
    const brk = i === R.length || r5(R[i]) < +R[i - 1].after - 5;  // a 5h reset drops the reading by far more than noise
    if (brk) { const a = R[s], b = R[i - 1], f = +b.after - +a.before, w = +(b.w_after || b.w_before) - +a.w_before;
      if (w >= 1 && (!best || w > best.w)) best = { f, w, from: `${a.date} ${a.time}`, to: `${b.date} ${b.time}` }; s = i; }
  }
  function r5(r) { return +r.before; }
  if (best) console.log(`5h→weekly rate: ${(best.f / best.w).toFixed(2)} 5h pts per weekly pt (${(best.f / (best.w + 0.1)).toFixed(2)}–${(best.f / (best.w - 0.1)).toFixed(2)}), from 5h +${best.f.toFixed(1)} vs weekly +${best.w.toFixed(1)}, ${best.from} → ${best.to}`);
  else console.log('5h→weekly rate: no stretch yet with weekly up 1+ point');
}

// ---------- SCORECARD (Maude fix 2) ----------
// Interval score for an 80% range (Gneiting & Raftery): width + 10 × how far the real cost fell outside it.
// A wide range pays for its width every time; a narrow one pays only when it misses. Lower is better.
{
  const ALPHA = 0.2, iscore = (a, x) => (x.hi - x.lo) + (2 / ALPHA) * (Math.max(0, x.lo - a) + Math.max(0, a - x.hi));
  const others = r => use.filter(x => x.chat !== r.chat).map(x => +x.cost);
  const byChat = {}; for (const r of [...use].sort((a, b) => a.id.localeCompare(b.id) || +a.turn - +b.turn)) (byChat[r.chat] = byChat[r.chat] || []).push(r);
  const prevIn = r => { const c = byChat[r.chat], k = c.indexOf(r); return k > 0 ? +c[k - 1].cost : null; };
  const models = {
    'NEW (per kind)':        r => newPred(r, fit(use.filter(x => x.chat !== r.chat))),
    'OLD (shipped before)':  r => oldPred(r),
    'LIVE (logger at send)': r => r.est_pct === '' || r.est_pct == null ? null : { p: +r.est_pct, lo: +r.est_lo, hi: +r.est_hi },
    'LIVE (during reply)':   r => r.live_pct === '' || r.live_pct == null ? null : { p: +r.live_pct, lo: +r.live_lo, hi: +r.live_hi },
    'baseline: median':      r => { const o = others(r); return { p: med(o), lo: q(o, 0.1), hi: q(o, 0.9) }; },
    'baseline: last turn':   r => { const l = prevIn(r); if (l == null) { const o = others(r); return { p: med(o), lo: q(o, 0.1), hi: q(o, 0.9) }; } return { p: l, lo: Math.max(0, l - 0.1), hi: l + 0.1 }; },
    'baseline: fixed 0–0.45': () => ({ p: 0.2, lo: 0, hi: 0.45 }),
  };
  const card = [];
  for (const [name, f] of Object.entries(models)) {
    const g = use.map(r => ({ r, a: +r.cost, x: f(r) })).filter(z => z.x);
    if (!g.length) continue;
    const tot = g.reduce((s, z) => s + z.a, 0), heavy = g.filter(z => +z.r.steps_est >= 5);
    const row = { model: name, n: g.length,
      in_range_pct: Math.round(g.filter(z => inR(z.a, z.x)).length / g.length * 100),
      avg_width: +(g.reduce((s, z) => s + z.x.hi - z.x.lo, 0) / g.length).toFixed(2),
      interval_score: +(g.reduce((s, z) => s + iscore(z.a, z.x), 0) / g.length).toFixed(2),
      avg_miss: +(g.reduce((s, z) => s + Math.abs(z.a - z.x.p), 0) / g.length).toFixed(2),
      usage_above_range_pct: tot ? Math.round(g.reduce((s, z) => s + Math.max(0, z.a - z.x.hi - TOL), 0) / tot * 100) : 0,
      heavy_in_range: heavy.length ? `${heavy.filter(z => inR(z.a, z.x)).length}/${heavy.length}` : '' };
    card.push(row);
  }
  const best = card.filter(c => c.model.startsWith('baseline')).reduce((b, c) => !b || c.interval_score < b.interval_score ? c : b, null);
  console.log('\nSCORECARD (lower interval score is better; it charges for width and for misses)');
  console.log('  model                    n  in range  width  int.score  miss   usage above range  heavy (5+ steps) in range');
  for (const c of card) console.log(`  ${c.model.padEnd(23)} ${String(c.n).padStart(3)}  ${String(c.in_range_pct).padStart(6)}%  ${c.avg_width.toFixed(2).padStart(5)}  ${c.interval_score.toFixed(2).padStart(8)}  ${c.avg_miss.toFixed(2).padStart(5)}  ${String(c.usage_above_range_pct).padStart(10)}%  ${c.heavy_in_range.padStart(10)}`);
  for (const c of card.filter(c => !c.model.startsWith('baseline')))
    console.log(`  ${c.model}: ${c.n < 20 ? `too few rows to judge (${c.n} of 20)` : `${c.interval_score < best.interval_score ? 'BEATS' : 'does not beat'} the best baseline (${best.model}, ${best.interval_score})`}`);
  fs.writeFileSync(path.join(DIR, 'scorecard.json'), JSON.stringify({ made: new Date().toISOString(), rows: use.length, alpha: ALPHA, tol: TOL, best_baseline: best.model, card }, null, 1) + '\n');
}
