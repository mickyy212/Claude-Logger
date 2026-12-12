// Record a driven Claude Coin batch from coin/runs.csv (one row per reading gap, in order).
//   node coin/driven.js <run> [--dry]
// runs.csv: run,seq,kind(action|gap),h_before,h_after,w_before,w_after,reply_ok
//   h = five_hour.utilization_precise, w = weekly precise; reply_ok = 1 if the reply ended with "four hundred", 0 if not, empty = not checked.
// Driver steps (gaps) also use the weekly limit, so the coins get their 5h share of the weekly rise over the span:
//   w_cost = (w_last_after - w_first_before) * (sum of action 5h costs / (h_last_after - h_first_before))
//   coin_pct = w_cost / actions; coins_per_week = 100 / coin_pct
//   err_pct (1 SD) = sqrt((sd5 / (mean5*sqrt(n)))^2 + (0.041 / w_span)^2 + 0.03^2)  (action spread, 0.1 weekly step, driver-ratio assumption)
const fs = require('fs'), path = require('path');
const RUNS = path.join(__dirname, 'runs.csv'), OUT = path.join(__dirname, 'coin.csv');
const run = process.argv[2], dry = process.argv.includes('--dry');
if (!run || !/^r\d{8}[a-z]?$/.test(run)) { console.error('usage: node coin/driven.js rYYYYMMDD[x] [--dry]'); process.exit(1); }
const csv = t => { const L = t.trim().split(/\r?\n/), h = L[0].split(','); return L.slice(1).filter(Boolean).map(l => { const v = l.split(','); return Object.fromEntries(h.map((k, i) => [k, v[i] ?? ''])); }); };
const bad = m => { console.error('REFUSED: ' + m); process.exit(2); };
const R = csv(fs.readFileSync(RUNS, 'utf8')).filter(r => r.run === run).sort((a, b) => a.seq - b.seq);
const A = R.filter(r => r.kind === 'action' && r.reply_ok !== '0');
if (A.length < 10) bad(`${A.length} good actions (need 10+)`);
for (let i = 1; i < R.length; i++) if (+R[i].h_before !== +R[i - 1].h_after || +R[i].w_before !== +R[i - 1].w_after) bad(`readings don't chain at seq ${R[i].seq}`);
for (const r of R) { if (+r.h_after < +r.h_before) bad(`5h went down at seq ${r.seq} (reset?)`); if (+r.w_after < +r.w_before) bad(`weekly went down at seq ${r.seq}`); }
const c5 = A.map(r => +(r.h_after - r.h_before).toFixed(2));
if (c5.some(x => x > 1.5)) bad('an action cost over 1.5% of 5h (other usage?)');
const n = A.length, s5 = c5.reduce((a, b) => a + b, 0), m5 = s5 / n, sd = Math.sqrt(c5.reduce((a, b) => a + (b - m5) ** 2, 0) / (n - 1));
const h0 = +R[0].h_before, h1 = +R[R.length - 1].h_after, w0 = +R[0].w_before, w1 = +R[R.length - 1].w_after, wspan = +(w1 - w0).toFixed(2);
if (!(wspan > 0)) bad('weekly did not move');
const wc = wspan * s5 / (h1 - h0), coin = wc / n, cpw = 100 / coin;
const err = Math.sqrt((sd / (m5 * Math.sqrt(n))) ** 2 + (0.041 / wspan) ** 2 + 0.03 ** 2) * 100;
const date = `${run.slice(1, 5)}-${run.slice(5, 7)}-${run.slice(7, 9)}`;
const row = [date, 'Claude Pro', 'Opus 5.5 Medium', 'coin-v1', n, w0, w1, wc.toFixed(2), coin.toFixed(4), cpw.toFixed(0), err.toFixed(1), run];
console.log(`run ${run}: ${n} actions, 5h per action mean ${m5.toFixed(3)} (sd ${sd.toFixed(2)}, ${Math.min(...c5)}–${Math.max(...c5)}), span 5h ${h0}→${h1}, weekly ${w0}→${w1} → coin ${coin.toFixed(4)}% of a week = ${cpw.toFixed(0)} coins/week ±${err.toFixed(1)}% (1 SD)`);
if (dry) process.exit(0);
const H = 'date,plan,model,action,repeats,w_before,w_after,w_cost,coin_pct,coins_per_week,err_pct,run';
let lines = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').trim().split('\n') : [H];
lines[0] = H;
lines = lines.filter((l, i) => !i || !l.endsWith(',' + run));
lines.push(row.join(','));
fs.writeFileSync(OUT, lines.join('\n') + '\n');
console.log('written to coin/coin.csv');
