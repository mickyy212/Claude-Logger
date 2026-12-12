#!/usr/bin/env node
// Claude Coin estimate: what a prompt will cost, in Claude Coins, with the % of the 5-hour limit in brackets.
// Used by Claude Coin mode (coin/COIN-MODE.md). Nothing is written; no prompt text is kept.
//
//   node coin/estimate.js --table                     one line per kind (Claude loads this once, at "Claude Coin enable")
//   node coin/estimate.js "<prompt>" [--followup] [--ctx 80] [--kind web]
//
// Method: the % comes from the site's model (logger/usage-model.js: per-kind priors blended with Joey's trusted
// logged turns). 1 coin = the 5-hour % of one coin-v1 action, averaged over every action row in coin/runs.csv
// (so it updates each Monday run). On 2026-12-12: 0.59% per coin, which matches 0.098% of a week x 6.1.
const fs = require('fs'), path = require('path');
const UM = require('../logger/usage-model.js');
const ROOT = path.join(__dirname, '..');

function readCsv(file) {
  if (!fs.existsSync(file)) return [];
  const lines = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
  const head = lines.shift().split(',');
  return lines.map(l => { const c = l.split(','); const o = {}; head.forEach((h, i) => { o[h] = c[i] === undefined ? '' : c[i]; }); return o; });
}

function coinRate() {
  const acts = readCsv(path.join(__dirname, 'runs.csv')).filter(r => r.kind === 'action' && r.h_after !== '' && r.h_before !== '');
  const costs = acts.map(r => +r.h_after - +r.h_before).filter(x => isFinite(x) && x > 0);
  if (!costs.length) return { pct: 0.6, n: 0, runs: 0 };
  const runs = new Set(acts.map(r => r.run)).size;
  return { pct: +(costs.reduce((a, b) => a + b, 0) / costs.length).toFixed(3), n: costs.length, runs };
}

const rows = readCsv(path.join(ROOT, 'browser-calibration', 'logger.csv'));
const coin = coinRate();
const c = x => (x / coin.pct).toFixed(1);
const fmt = p => `Estimate ${c(p.pct)} coins (${p.pct}% of 5-hour limit) · range ${c(p.lo)}–${c(p.hi)} coins (${p.lo}–${p.hi}%)`;

const args = process.argv.slice(2);
const flag = n => args.includes(n);
const opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const ctxK = +(opt('--ctx') || 0);

if (flag('--table')) {
  console.log(`Claude Coin table · 1 coin = ${coin.pct}% of the 5-hour limit (${coin.n} coin actions, ${coin.runs} run${coin.runs === 1 ? '' : 's'}) · model v${UM.MODEL_V}, ${rows.filter(UM.trusted).length} trusted turns`);
  const table = UM.KINDS.map(k => ({ k, p: UM.predict({ kind: k, first: k !== 'followup' && k !== 'read', ctxK }, rows) }));
  for (const { k, p } of table) console.log(`${k.padEnd(9)} ${UM.NAMES[k].padEnd(27)} ${fmt(p)}  [own turns: ${p.n}]`);
  console.log('Long chats: add ~0.4% (0.7 coin) per 100k tokens of chat above 40k. Live reply: no tool call = light, each tool call moves it up:');
  for (const s of Object.keys(UM.LIVE_PRIORS)) { const p = UM.live(+s, rows, null); console.log(`  ${s === '1' ? 'no tool call' : s + '+ steps'}`.padEnd(15) + fmt(p)); }
  process.exit(0);
}

const text = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && ['--ctx', '--kind'].includes(args[i - 1]))).join(' ');
if (!text && !opt('--kind')) { console.error('usage: node coin/estimate.js "<prompt>" [--followup] [--ctx K] [--kind KIND] | --table'); process.exit(1); }
const k = opt('--kind');
if (k && !UM.KINDS.includes(k)) { console.error('kind must be one of: ' + UM.KINDS.join(', ')); process.exit(1); }
const p = k ? UM.predict({ kind: k, first: !flag('--followup'), ctxK }, rows) : UM.fromPrompt(text, { followup: flag('--followup'), ctxK }, rows);
console.log(`${fmt(p)} · kind: ${UM.NAMES[p.kind]} (${p.n} of your turns)`);
