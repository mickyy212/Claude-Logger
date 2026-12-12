// Merge an ETA tracker export (duet-eta-*.csv) into data/eta.csv.
//   node tools/import.js <export.csv> [--dry]
// Refuses the WHOLE file if any cell is free text: rows may hold numbers, ids, dates and fixed keywords only.
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'data', 'eta.csv');
const COLS = ['id', 'v', 'mv', 'date', 'time', 'chat', 'turn', 'model', 'ctx_k', 'pause_min', 'cold', 'kind', 'verbs',
  'prompt_chars', 'prompt_words', 'has_url', 'question', 'attachments', 'eta_s', 'eta_lo', 'eta_hi', 'eta_n',
  'first_s', 'secs', 'steps', 'reply_chars', 'artifact', 'stated_eta_s', 'in_range', 'err_s', 'tags'];
const KINDS = new Set(['film', 'build', 'web', 'repo', 'code', 'files', 'long', 'short']);
const VERBS = new Set(['build', 'film', 'artifact', 'web', 'code', 'repo', 'resume', 'explain', 'edit', 'recall']);
const num = v => v === '' || /^-?\d+(\.\d+)?$/.test(v);
const OK = {
  id: v => /^\d{14}-[a-z0-9]{1,6}-\d+$/.test(v), v: v => /^[\d.]+$/.test(v), mv: v => /^\w{0,8}$/.test(v),
  date: v => /^\d{4}-\d\d-\d\d$/.test(v), time: v => /^\d\d:\d\d$/.test(v), chat: v => /^[a-z0-9]{1,6}$/.test(v),
  model: v => /^[\w. -]{0,30}$/.test(v) && !/\b\w+@\w+/.test(v), kind: v => KINDS.has(v),
  verbs: v => v === '' || v.split(' ').every(w => VERBS.has(w)),
  tags: v => v === '' || v.split(';').every(p => /^[\w-]+=[\w.-]+$/.test(p)),
};
const file = process.argv[2];
if (!file) { console.error('usage: node tools/import.js <export.csv> [--dry]'); process.exit(1); }
const parse = f => { const L = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/); return { head: L[0].split(','), rows: L.slice(1).filter(Boolean).map(l => l.split(',')) }; };
const inc = parse(file);
if (inc.head.join(',') !== COLS.join(',')) { console.error('refused: not an ETA tracker export (header differs)'); process.exit(1); }
for (const [i, r] of inc.rows.entries()) {
  if (r.length !== COLS.length) { console.error(`refused: row ${i + 2} has ${r.length} cells, expected ${COLS.length}`); process.exit(1); }
  for (const [j, c] of COLS.entries()) {
    const ok = (OK[c] || num)(r[j]);
    if (!ok) { console.error(`refused: row ${i + 2} column ${c} is not allowed (free text?)`); process.exit(1); }
  }
}
const have = fs.existsSync(OUT) ? parse(OUT).rows : [];
const ids = new Set(have.map(r => r[0]));
const fresh = inc.rows.filter(r => !ids.has(r[0]));
const all = [...have, ...fresh].sort((a, b) => a[0].localeCompare(b[0]));
if (!process.argv.includes('--dry')) fs.writeFileSync(OUT, [COLS.join(','), ...all.map(r => r.join(','))].join('\n') + '\n');
console.log(`${fresh.length} new rows (${inc.rows.length - fresh.length} already there), ${all.length} total.`);
