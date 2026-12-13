// Merge a CSV exported by the Duet logger userscript into browser-calibration/logger.csv.
// This is the check before each push (plan, risks): every cell must be a number, a short id,
// or one of the fixed keywords. Any free text and the whole file is refused.
//
//   node logger/import.js <downloaded.csv> [--dry]
//   node logger/import.js --check            check the repo files only
// A weekly export (duet-weekly-*.csv, v0.1.3+) is told apart by its header and goes to
// browser-calibration/logger-weekly.csv. Turn files from v<0.1.3 (no w_ columns) are padded.
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'browser-calibration', 'logger.csv');
const WOUT = path.join(__dirname, '..', 'browser-calibration', 'logger-weekly.csv');
const COLS = ['id', 'v', 'date', 'time', 'chat', 'turn', 'model', 'ctx_k', 'pause_min', 'cold', 'before', 'after',
  'cost', 'late_delta', 'secs', 'steps_est', 'reply_chars', 'artifact', 'attachments', 'prompt_chars',
  'prompt_words', 'verbs', 'has_url', 'question', 'other_usage', 'reset', 'tags', 'w_before', 'w_after', 'w_cost',
  'est_pct', 'est_lo', 'est_hi', 'est_kind', 'tok_read_k', 'tok_new_k', 'tok_out_k', 'wtok_k',
  'live_kind', 'live_steps', 'live_pct', 'live_lo', 'live_hi', 'live_s',
  // v0.7.0: ETA (reply time), export only; kept apart from the usage columns above (eta/README.md)
  'eta_mv', 'eta_kind', 'eta_s', 'eta_lo', 'eta_hi', 'eta_n', 'eta_first_s', 'eta_secs', 'eta_steps',
  'eta_live_s', 'eta_live', 'eta_live_lo', 'eta_live_hi', 'eta_stated_s', 'eta_in_range', 'eta_err_s', 'eta_ok', 'eta_flags'];
const LIVE = COLS.slice(0, 44);  // v0.5.0–0.6.3 turn files (no eta columns)
const OLD = COLS.slice(0, 27);  // v0.1.0–0.1.2 turn files
const MID = COLS.slice(0, 30);  // v0.1.3–0.1.11 turn files (no estimate columns)
const EST = COLS.slice(0, 34);  // v0.2.0–0.3.2 turn files (no token columns)
const TOK = COLS.slice(0, 38);  // v0.4.0 turn files (no live columns)
const KINDS = new Set(['goahead', 'motion', 'build', 'artifact', 'web', 'code', 'repo_open', 'read', 'recall', 'short', 'followup']);
const WCOLS = ['id', 'v', 'date', 'time', 'w_from', 'w_to', 'w_delta', 'five_used', 'turns', 'chats', 'mins',
  'five_per_w', 'other_usage', 'reset', 'eta_turns', 'eta_ok_n', 'eta_secs', 'eta_in_n'];
const WOLD = WCOLS.slice(0, 14);  // weekly files before v0.7.0
const ETA_KINDS = new Set(['film', 'build', 'web', 'repo', 'code', 'files', 'long', 'short']);
const VERBS = new Set(['build', 'film', 'artifact', 'web', 'code', 'repo', 'resume', 'explain', 'edit', 'recall']);
const num = /^-?\d+(\.\d+)?$/;
const rule = {
  id: /^\d{14}(-[0-9a-z]{1,6})?$/, v: /^\d+\.\d+\.\d+$/, date: /^\d{4}-\d{2}-\d{2}$/, time: /^\d{2}:\d{2}$/,
  chat: /^[0-9a-z]{1,6}$/, model: /^[\w. -]{0,30}$/,
  verbs: v => v === '' || v.split(' ').every(w => VERBS.has(w)),
  tags: v => v === '' || v.split(';').every(p => /^[\w-]+=[\w.-]+$/.test(p)),
  est_kind: v => v === '' || KINDS.has(v),
  live_kind: v => v === '' || v === 'light' || v === 'tool',
  eta_kind: v => v === '' || ETA_KINDS.has(v),
  eta_flags: v => v === '' || v.split(';').every(p => /^(cut|hidden|nostream|cap)=1$/.test(p)),
};
const ok = (c, v) => {
  const r = rule[c];
  if (!r) return v === '' || num.test(v);
  return typeof r === 'function' ? r(v) : r.test(v);
};

function parse(file) {
  const lines = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
  const head = lines.shift().split(',').join(',');
  const kind = head === WCOLS.join(',') ? 'weekly' : head === WOLD.join(',') ? 'wold' : head === LIVE.join(',') ? 'live' : head === COLS.join(',') ? 'turns' : head === MID.join(',') ? 'mid' : head === EST.join(',') ? 'est' : head === TOK.join(',') ? 'tok' : head === OLD.join(',') ? 'old' : null;
  if (!kind) throw new Error(`${file}: header differs from the logger's columns`);
  const cols = kind === 'weekly' ? WCOLS : kind === 'wold' ? WOLD : kind === 'live' ? LIVE : kind === 'old' ? OLD : kind === 'mid' ? MID : kind === 'est' ? EST : kind === 'tok' ? TOK : COLS;
  const bad = [];
  const out = lines.filter(Boolean).map((l, i) => {
    const cells = l.split(',');
    if (cells.length !== cols.length) bad.push(`row ${i + 2}: ${cells.length} cells`);
    cols.forEach((c, j) => { if (!ok(c, cells[j] ?? '')) bad.push(`row ${i + 2} ${c}: not allowed`); });
    while (['old', 'mid', 'est', 'tok', 'live'].includes(kind) && cells.length < COLS.length) cells.push('');  // older files lack later columns
    while (kind === 'wold' && cells.length < WCOLS.length) cells.push('');
    return cells;
  });
  out.kind = kind === 'weekly' || kind === 'wold' ? 'weekly' : 'turns';
  if (bad.length) throw new Error(`${file}: refused (no free text allowed in the public repo)\n  ` + bad.slice(0, 10).join('\n  '));
  return out;
}

const args = process.argv.slice(2);
const have = fs.existsSync(OUT) ? parse(OUT) : [];
const whave = fs.existsSync(WOUT) ? parse(WOUT) : [];
if (args[0] === '--check') { console.log(`logger.csv ok: ${have.length} rows; logger-weekly.csv ok: ${whave.length} ticks`); process.exit(0); }
if (!args[0]) { console.error('usage: node logger/import.js <downloaded.csv> [--dry] | --check'); process.exit(1); }
const incoming = parse(args[0]);
if (incoming.kind === 'weekly') {
  const ids = new Set(whave.map(r => r[0]));
  const fresh = incoming.filter(r => !ids.has(r[0]));
  const all = [...whave, ...fresh].sort((a, b) => a[0].localeCompare(b[0]));
  console.log(`${fresh.length} new weekly ticks (${incoming.length - fresh.length} already there), ${all.length} total.`);
  // A tick with turns=0 only started the tally (first tick after install or a clear): it covers part of a step, so skip it.
  // Weekly readings move in 0.1 steps, so one tick's ratio is noisy: pool them (sum five_used / sum w_delta).
  const use = all.filter(r => r[13] !== '1' && r[8] !== '0' && r[11] !== '');
  const fu = use.reduce((a, r) => a + +r[7], 0), wd = use.reduce((a, r) => a + +r[6], 0);
  if (wd > 0) console.log(`all usable ticks: 5h used per 1 pt weekly = ${(fu / wd).toFixed(2)} (pooled over ${use.length}; ${all.length - use.length} skipped as partial or reset)`);
  if (!args.includes('--dry')) fs.writeFileSync(WOUT, [WCOLS.join(','), ...all.map(r => r.join(','))].join('\n') + '\n');
  process.exit(0);
}
// v0.1.0/0.1.1 flagged every turn as a 5h reset (resets_at jitter), so cost came out empty.
// Repair: usage did not fall, so the turn's cost is after − before; tagged fix=reset.
// Their ctx_k (flat 38) and steps_est (always 1) are not usable: fit only on v ≥ 0.1.2 for those.
const older = v => { const [a, b, c] = v.split('.').map(Number); return a === 0 && (b < 1 || (b === 1 && c < 2)); };
let fixed = 0;
for (const r of incoming) {
  if (!older(r[1]) || r[25] !== '1' || r[10] === '' || r[11] === '' || r[12] !== '') continue;
  const d = +r[11] - +r[10];
  if (d < -0.05) continue;  // usage fell: a real reset
  r[12] = String(+Math.max(0, d).toFixed(2)); r[25] = '0';
  r[26] = [r[26], 'fix=reset'].filter(Boolean).join(';'); fixed++;
}
if (fixed) console.log(`repaired ${fixed} rows wrongly flagged as resets (v<0.1.2)`);
// Account and plan (browser-calibration/accounts.json): Joey doesn't type tags in the box, so new rows are tagged here
// by their id time. A row that already has acct= (set in the box) keeps it.
const ACC = path.join(__dirname, '..', 'browser-calibration', 'accounts.json');
if (fs.existsSync(ACC)) {
  const acc = JSON.parse(fs.readFileSync(ACC, 'utf8'));
  const sw = (acc.switches || []).slice().sort((a, b) => a.from_id.localeCompare(b.from_id));
  for (const r of incoming) {
    if (/\bacct=/.test(r[26])) continue;
    let a = acc.default || {}; for (const x of sw) if (r[0].slice(0, 14) >= x.from_id) a = x;
    if (a.acct) r[26] = [r[26], `acct=${a.acct}`, a.plan ? `plan=${a.plan}` : ''].filter(Boolean).join(';');
  }
}
// id + turn: two quick sends in the same second share an id (1pi3tk turns 4/5 lost one row before this)
const key = r => `${r[0]}|${r[5]}`;
const ids = new Set(have.map(key));
const fresh = incoming.filter(r => !ids.has(key(r)));
const all = [...have, ...fresh].sort((a, b) => a[0].localeCompare(b[0]) || (+a[5]) - (+b[5]));
const costs = fresh.map(r => +r[12]).filter((x, i) => fresh[i][12] !== '' && fresh[i][24] === '0');
console.log(`${fresh.length} new rows (${incoming.length - fresh.length} already there), ${all.length} total.`);
if (costs.length) console.log(`new clean rows: ${costs.length}, mean cost ${(costs.reduce((a, b) => a + b, 0) / costs.length).toFixed(2)}%`);
if (!args.includes('--dry')) fs.writeFileSync(OUT, [COLS.join(','), ...all.map(r => r.join(','))].join('\n') + '\n');
