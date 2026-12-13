// Score the logger's silent ETA (reply time) from browser-calibration/logger.csv, the eta_* columns (logger v0.7.0+).
// Same lessons as logger/score.js for usage: only trusted rows (eta_ok=1), graded against baselines, and the model
// re-run leave-one-chat-out so a chat never helps predict itself.
//   node eta/score.js        prints the scorecard, writes browser-calibration/eta-scorecard.json
const fs = require('fs'), path = require('path');
const M = require('./eta-model.js');
const CSV = path.join(__dirname, '..', 'browser-calibration', 'logger.csv');
const OUT = path.join(__dirname, '..', 'browser-calibration', 'eta-scorecard.json');
const lines = fs.readFileSync(CSV, 'utf8').trim().split(/\r?\n/), H = lines.shift().split(',');
const all = lines.map(l => Object.fromEntries(l.split(',').map((v, i) => [H[i], v])));
const withEta = all.filter(r => r.eta_mv);
const T = withEta.filter(r => r.eta_ok === '1' && +r.eta_secs > 0);
const pct = (s, p) => { if (!s.length) return null; const i = (s.length - 1) * p, a = Math.floor(i), b = Math.ceil(i); return s[a] + (s[b] - s[a]) * (i - a); };
// Interval score on the log scale (time errors are relative): width + 2/α × miss, α = 0.4 for a 20–80% range.
function grade(name, list) {  // list: [{secs, eta, lo, hi}]
  const u = list.filter(x => x && x.eta > 0 && x.lo > 0 && x.hi > 0);
  if (!u.length) return { name, n: 0 };
  const L = Math.log, a = 0.4;
  const is = u.map(x => { const y = L(x.secs), lo = L(x.lo), hi = L(x.hi); return (hi - lo) + (2 / a) * (Math.max(0, lo - y) + Math.max(0, y - hi)); });
  const fac = u.map(x => Math.exp(Math.abs(L(x.secs / x.eta)))).sort((p, q) => p - q);
  return { name, n: u.length, in_range: +(u.filter(x => x.secs >= x.lo && x.secs <= x.hi).length / u.length).toFixed(2),
    over: +(u.filter(x => x.secs > x.hi).length / u.length).toFixed(2), median_factor: +pct(fac, 0.5).toFixed(2),
    interval_score: +(is.reduce((p, q) => p + q, 0) / u.length).toFixed(2) };
}
const row = r => ({ kind: r.eta_kind, secs: +r.eta_secs, steps: +r.eta_steps, ok: r.eta_ok, tags: r.eta_flags || '' });
const asShown = T.map(r => ({ secs: +r.eta_secs, eta: +r.eta_s, lo: +r.eta_lo, hi: +r.eta_hi }));
const loco = T.map(r => { const others = T.filter(o => o.chat !== r.chat).map(row); const p = M.predict({ kind: r.eta_kind }, others); return { secs: +r.eta_secs, eta: p.eta, lo: p.lo, hi: p.hi }; });
const median = T.map(r => { const o = T.filter(x => x.chat !== r.chat).map(x => +x.eta_secs).sort((p, q) => p - q); return o.length ? { secs: +r.eta_secs, eta: pct(o, 0.5), lo: pct(o, 0.2), hi: pct(o, 0.8) } : null; });
const priors = T.map(r => { const p = M.predict({ kind: r.eta_kind }, []); return { secs: +r.eta_secs, eta: p.eta, lo: p.lo, hi: p.hi }; });
const live = T.filter(r => r.eta_live !== '').map(r => ({ secs: +r.eta_secs, eta: +r.eta_live, lo: +r.eta_live_lo, hi: +r.eta_live_hi }));
// Claude's stated ETA ("ETA ~15 min, continue? yes / no") describes the work AFTER the typed yes, so it is graded against
// the next turn of the same chat (13 Dec 2026 fix: before, it was graded on the asking reply itself, 10–120 s). The next
// turn must have a clean time (eta_secs > 0, not cut); the asking turn need not be trusted.
const byChat = {}; for (const r of withEta) (byChat[r.chat] = byChat[r.chat] || []).push(r);
const nextOf = r => (byChat[r.chat] || []).find(x => +x.turn === +r.turn + 1);
const stated = withEta.filter(r => r.eta_stated_s !== '').map(r => { const n = nextOf(r);
  return n && +n.eta_secs > 0 && !/\bcut=1\b/.test(n.eta_flags) ? { secs: +n.eta_secs, eta: +r.eta_stated_s, lo: +r.eta_stated_s * 0.67, hi: +r.eta_stated_s * 1.5 } : null; }).filter(Boolean);
// CANDIDATE (report only, logger frozen): a short go-ahead after a task (usage model's chatKinds) is timed from other
// chats' go-ahead turns (20/50/80th pct, 3+ needed), else from the planned kind's prior; every other row as 'loco'.
const U = require('../logger/usage-model.js'), GK = U.chatKinds(all);
const isGo = r => (GK.get(r) || {}).kind === 'goahead';
const cand = T.map((r, i) => { if (!isGo(r)) return loco[i];
  const o = T.filter(x => x.chat !== r.chat && isGo(x)).map(x => +x.eta_secs).sort((p, q) => p - q);
  if (o.length >= 3) return { secs: +r.eta_secs, eta: pct(o, 0.5), lo: pct(o, 0.2), hi: pct(o, 0.8) };
  const p = M.predict({ kind: 'build' }, T.filter(x => x.chat !== r.chat).map(row)); return { secs: +r.eta_secs, eta: p.eta, lo: p.lo, hi: p.hi }; });
const card = {
  updated: new Date().toISOString().slice(0, 16), rows_with_eta: withEta.length, trusted: T.length, chats: new Set(T.map(r => r.chat)).size,
  left_out: Object.fromEntries(['cut', 'hidden', 'nostream', 'cap'].map(f => [f, withEta.filter(r => new RegExp(`\\b${f}=1\\b`).test(r.eta_flags)).length])),
  models: [grade('ETA as shown at send (logged)', asShown), grade('ETA re-run, other chats only', loco), grade('baseline: always the median (other chats)', median),
    grade('baseline: priors only', priors), grade('live ETA at first tool call', live), grade("Claude's own stated ETA vs the turn after yes (×0.67–1.5)", stated),
    grade('CANDIDATE: + go-ahead kind (not shipped)', cand)],
};
fs.writeFileSync(OUT, JSON.stringify(card, null, 1) + '\n');
console.log(`ETA scorecard: ${T.length} trusted of ${withEta.length} rows with ETA (${all.length} logged), ${card.chats} chats. Left out: ${Object.entries(card.left_out).map(([k, n]) => `${k} ${n}`).join(', ')}`);
for (const m of card.models) console.log(m.n ? `  ${m.name.padEnd(44)} n ${String(m.n).padStart(3)}  in range ${Math.round(m.in_range * 100)}%  over ${Math.round(m.over * 100)}%  ×${m.median_factor} typical miss  interval score ${m.interval_score}` : `  ${m.name.padEnd(44)} no rows yet`);
if (T.length < 20) console.log('  (fewer than 20 trusted rows: too early to compare)');
