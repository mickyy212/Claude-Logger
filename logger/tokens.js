// Token-priced cost (Maude's review, fix 1: measure tokens, not percent).
//   node logger/tokens.js            fit the rate on browser-calibration/logger.csv, write token-rate.json
//   node logger/tokens.js --rows     also print every row: cost read vs token-priced cost
//   node logger/tokens.js --self-test   run on made-up rows to check the maths
//
// Each row from logger v0.4.0+ carries its tokens (wtok_k = 0.1 × context re-read + new input + 5 × output, in
// thousands). The usage reading moves in 0.1 steps, so one turn's read cost is rounded by up to ±0.05, often half
// the turn. Summed over many turns the rounding stays about the same size while the total grows, so
//   rate = Σ cost ÷ Σ wtok_k      (% of the 5h limit per 1k weighted tokens)
// is precise once the turns add up to a few points, and wtok_k × rate gives each row a cost far finer than 0.1.
// Rows used: a real cost, no 5h reset, no usage from elsewhere, reply read in full (no part=1).
// Error bars: bootstrap over rows (1 SD). With 30+ rows it also refits the three weights (least squares, all ≥ 0),
// to check the 0.1 / 1 / 5 guess; the guess stays in use until the refit clearly beats it.
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', 'browser-calibration');
const W = { read: 0.1, fresh: 1, out: 5 };  // the default weights, as in the logger

function load(file) {
  const L = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
  const H = L[0].split(',');
  return L.slice(1).map(l => { const v = l.split(','); return Object.fromEntries(H.map((k, i) => [k, v[i] ?? ''])); });
}
const usable = r => r.wtok_k !== '' && r.wtok_k != null && r.cost !== '' && String(r.reset) === '0' && String(r.other_usage) === '0' && !/\bpart=1\b/.test(r.tags || '');
const wt = (r, w = W) => w.read * +r.tok_read_k + w.fresh * +r.tok_new_k + w.out * +r.tok_out_k;
const sum = a => a.reduce((x, y) => x + y, 0);
const corr = (a, b) => { const n = a.length, ma = sum(a) / n, mb = sum(b) / n;
  const c = sum(a.map((x, i) => (x - ma) * (b[i] - mb))), va = sum(a.map(x => (x - ma) ** 2)), vb = sum(b.map(x => (x - mb) ** 2));
  return va && vb ? c / Math.sqrt(va * vb) : NaN; };
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// least squares cost ≈ a·read + b·new + c·out, no intercept, all ≥ 0 (drop a term that goes negative and refit)
function fitWeights(R) {
  const keys = ['tok_read_k', 'tok_new_k', 'tok_out_k'];
  let on = [0, 1, 2];
  for (let pass = 0; pass < 3; pass++) {
    const X = R.map(r => on.map(j => +r[keys[j]])), y = R.map(r => +r.cost), m = on.length;
    const A = Array.from({ length: m }, (_, i) => Array.from({ length: m }, (_, j) => sum(X.map(x => x[i] * x[j]))));
    const b = Array.from({ length: m }, (_, i) => sum(X.map((x, k) => x[i] * y[k])));
    for (let i = 0; i < m; i++) {  // Gauss-Jordan
      let p = i; for (let k = i + 1; k < m; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k;
      [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
      if (!A[i][i]) return null;
      for (let k = 0; k < m; k++) if (k !== i) { const f = A[k][i] / A[i][i]; for (let j = i; j < m; j++) A[k][j] -= f * A[i][j]; b[k] -= f * b[i]; }
    }
    const coef = b.map((v, i) => v / A[i][i]);
    const neg = coef.findIndex(c => c < 0);
    if (neg < 0) { const out = [0, 0, 0]; on.forEach((j, i) => { out[j] = coef[i]; }); return out; }
    on = on.filter((_, i) => i !== neg); if (!on.length) return null;
  }
  return null;
}

function analyse(rows, { printRows = false, write = false } = {}) {
  const R = rows.filter(usable);
  const withTok = rows.filter(r => r.wtok_k !== '' && r.wtok_k != null).length;
  console.log(`${rows.length} rows, ${withTok} with tokens (logger v0.4.0+), ${R.length} usable for the rate`);
  if (R.length < 5) { console.log('Not enough rows with tokens yet: need 5+, adding up to 2+ points. Export after some normal use.'); return null; }
  const cost = sum(R.map(r => +r.cost)), tok = sum(R.map(r => wt(r)));
  const rate = cost / tok;
  const boots = [];
  for (let b = 0; b < 1000; b++) { let c = 0, t = 0; for (let i = 0; i < R.length; i++) { const r = R[Math.floor(rnd() * R.length)]; c += +r.cost; t += wt(r); } if (t) boots.push(c / t); }
  const mb = sum(boots) / boots.length, sd = Math.sqrt(sum(boots.map(x => (x - mb) ** 2)) / boots.length);
  const pred = R.map(r => wt(r) * rate), act = R.map(r => +r.cost);
  const mae = sum(pred.map((p, i) => Math.abs(p - act[i]))) / R.length;
  const medCost = [...act].sort((a, b) => a - b)[R.length >> 1];
  const maeMed = sum(act.map(a => Math.abs(a - medCost))) / R.length;
  console.log(`rate: ${(rate * 1000).toFixed(3)}% of the 5h limit per 1M weighted tokens (±${(sd / rate * 100).toFixed(1)}%, 1 SD), from ${cost.toFixed(1)} pts over ${R.length} turns${cost < 2 ? '  (under 2 pts: rough)' : ''}`);
  console.log(`check: token-priced cost vs reading, correlation ${corr(pred, act).toFixed(2)}, average gap ±${mae.toFixed(3)} (reading rounding alone ≈ ±0.03); always-the-median guess ±${maeMed.toFixed(3)}`);
  let wfit = null;
  if (R.length >= 30) {
    const c = fitWeights(R);
    if (c) {
      const p2 = R.map(r => c[0] * +r.tok_read_k + c[1] * +r.tok_new_k + c[2] * +r.tok_out_k);
      const mae2 = sum(p2.map((p, i) => Math.abs(p - act[i]))) / R.length;
      const rel = c[1] ? c.map(x => +(x / c[1]).toFixed(3)) : null;
      wfit = { read: rel && rel[0], fresh: 1, out: rel && rel[2], mae: +mae2.toFixed(3) };
      console.log(`refit weights (in-sample): read ${rel ? rel[0] : '?'} · new 1 · out ${rel ? rel[2] : '?'} (guess 0.1 · 1 · 5), average gap ±${mae2.toFixed(3)} vs ±${mae.toFixed(3)}`);
    }
  } else console.log(`weights: 0.1 · 1 · 5 (guess); refit once there are 30+ usable rows (${R.length} now)`);
  if (printRows) for (const r of R) console.log(`  ${r.id} t${r.turn} steps ${r.steps_est}  ${r.wtok_k}k tok  read ${(+r.cost).toFixed(1)}  tok ${(wt(r) * rate).toFixed(3)}`);
  const out = { rows: R.length, pts: +cost.toFixed(2), rate_pct_per_ktok: +rate.toFixed(6), sd_pct: +(sd / rate * 100).toFixed(1),
    weights: W, refit: wfit, mae: +mae.toFixed(3), mae_median_guess: +maeMed.toFixed(3) };
  if (write) { fs.writeFileSync(path.join(DIR, 'token-rate.json'), JSON.stringify(out, null, 1) + '\n'); console.log('wrote browser-calibration/token-rate.json'); }
  return out;
}

if (process.argv.includes('--self-test')) {
  // Made-up turns with a known true rate (0.004% per 1k weighted tokens) and real 0.1-step readings around them.
  const TRUE = 0.004, rows = []; let u = 20;
  for (let i = 0; i < 60; i++) {
    const tools = rnd() < 0.33 ? 2 + Math.floor(rnd() * 8) : 0, ctx = 40 + i * 2;
    const read = ctx * (tools + 1) + tools * tools * 3, fresh = 0.1 + tools * (1 + rnd() * 5), out = 0.1 + rnd() * 0.6 + tools * 0.1;
    const w = 0.1 * read + fresh + 5 * out, before = +u.toFixed(1); u += w * TRUE; const after = +u.toFixed(1);
    rows.push({ id: String(i), turn: '2', steps_est: String(tools + 1), cost: String(+(after - before).toFixed(2)), reset: '0', other_usage: '0', tags: 'src=api',
      tok_read_k: read.toFixed(1), tok_new_k: fresh.toFixed(1), tok_out_k: out.toFixed(1), wtok_k: w.toFixed(1) });
  }
  const o = analyse(rows);
  const err = Math.abs(o.rate_pct_per_ktok - TRUE) / TRUE * 100;
  console.log(`self-test: true rate ${TRUE}, fitted ${o.rate_pct_per_ktok} (${err.toFixed(1)}% off) → ${err < 5 ? 'PASS' : 'FAIL'}`);
  process.exit(err < 5 ? 0 : 1);
}
if (!fs.existsSync(path.join(DIR, 'logger.csv'))) { console.log('No logger.csv yet: import an export first.'); process.exit(0); }
const res = analyse(load(path.join(DIR, 'logger.csv')), { printRows: process.argv.includes('--rows'), write: true });
if (!res) process.exit(0);
