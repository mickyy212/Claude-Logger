// Score the ETA tracker on data/eta.csv and write data/eta-fit.json (read by index.html).
//   node tools/fit.js
// LIVE = the ETA each row got at send time. REPLAY = today's model re-run on each row using only the rows
// before it (what the tracker would say now), so model changes can be compared on the same turns.
const fs = require('fs'), path = require('path');
const M = require('../eta-model.js');
const F = path.join(__dirname, '..', 'data', 'eta.csv');
const L = fs.existsSync(F) ? fs.readFileSync(F, 'utf8').trim().split(/\r?\n/) : [];
const head = (L[0] || '').split(',');
const rows = L.slice(1).filter(Boolean).map(l => { const v = l.split(','); return Object.fromEntries(head.map((k, i) => [k, v[i] ?? ''])); });
const live = M.score(rows);
const replayed = rows.map((r, i) => { const p = M.predict({ ...r, kind: r.kind }, rows.slice(0, i)); return { ...r, eta_s: p.eta, eta_lo: p.lo, eta_hi: p.hi }; });
const replay = M.score(replayed);
const byKind = {};
for (const k of M.KINDS) {
  const rs = rows.filter(r => r.kind === k), u = rs.filter(M.usable);
  if (!rs.length) continue;
  const s = u.map(r => +r.secs).sort((a, b) => a - b);
  byKind[k] = { rows: rs.length, usable: u.length, median_s: s.length ? s[s.length >> 1] : null, now: M.predict({ kind: k }, rows), live: M.score(rs) };
}
const stated = rows.filter(r => M.usable(r) && r.stated_eta_s !== '').map(r => ({ said: +r.stated_eta_s, actual: +r.secs }));
const out = { updated: new Date().toISOString(), model: M.MODEL_V, rows: rows.length, live, replay, byKind,
  stated: { n: stated.length, median_factor: stated.length ? +Math.exp(stated.map(x => Math.abs(Math.log(x.actual / Math.max(1, x.said)))).sort((a, b) => a - b)[stated.length >> 1]).toFixed(2) : null } };
fs.writeFileSync(path.join(__dirname, '..', 'data', 'eta-fit.json'), JSON.stringify(out, null, 1) + '\n');
const p = x => x == null ? '–' : `${Math.round(x * 100)}%`;
console.log(`${rows.length} rows, ${live.n} timed turns. LIVE: ${p(live.in_range)} in range, median miss ${live.median_err_s ?? '–'} s. REPLAY (model ${M.MODEL_V}): ${p(replay.in_range)} in range.`);
for (const [k, v] of Object.entries(byKind)) console.log(`  ${k.padEnd(6)} n=${v.usable}  median ${v.median_s ?? '–'} s  ETA now ${v.now.eta} s [${v.now.lo}–${v.now.hi}]  live ${p(v.live.in_range)}`);
if (stated.length) console.log(`  Claude's own stated ETAs: ${stated.length}, typically off by ×${out.stated.median_factor}`);
