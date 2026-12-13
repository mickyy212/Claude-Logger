// Duet usage model: predicts what share of the 5-hour limit a claude.ai prompt will use, before it is sent.
// Built like Duet-ETA's eta-model.js: one file for the page (browser), the logger userscript (copied in by
// logger/sync.js) and node tools.
// Method: each prompt gets a KIND from fixed keywords (the same groups the logger records; no prompt text kept).
// The estimate for a kind starts from a prior (the calibration table measured 2026-12-11) and moves toward
// the user's own logged turns of that kind as they pile up (weight n/(n+K)). The range is the 20th–80th
// percentile of those turns, blended the same way, always covering the median of your own turns, and never
// narrower than ±0.1 (readings move in 0.1 steps).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.UsageModel = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MODEL_V = '2';  // v2 (2026-12-13): short go-aheads take the size of the plan before them
  const K = 4;  // own turns needed before they outweigh the prior
  // Priors, % of the 5-hour limit: [estimate, low, high]. From the calibration table (meter/predict.js BROWSER_COSTS).
  const PRIORS = {
    followup:  [0.12, 0.05, 0.25],  // follow-up in the same chat
    short:     [0.5, 0.35, 0.65],   // first message, short answer
    repo_open: [0.6, 0.45, 0.75],   // first message that opens a repo
    read:      [0.6, 0.45, 0.75],   // follow-up that reads the repo
    recall:    [0.87, 0.65, 1.25],  // show my existing thing
    web:       [0.89, 0.65, 1.15],  // answer with web searches
    code:      [0.6, 0.45, 0.75],   // code reply
    artifact:  [1.37, 1.05, 1.95],  // small HTML artifact / page
    build:     [1.37, 1.05, 1.95],  // build or make something
    motion:    [4.27, 3.15, 6.15],  // animated film
  };
  const KINDS = Object.keys(PRIORS);
  const NAMES = { followup: 'Reply in an ongoing chat', short: 'Question in a new chat', repo_open: 'Opening a code project', read: 'Reading a code project',
    recall: 'Bringing back earlier work', web: 'Web search', code: 'Code', artifact: 'Web page or document', build: 'Making something', motion: 'Animation or video',
    goahead: 'Go-ahead for a planned job' };
  // Same keyword groups as logger/duet-logger.user.js
  const VERBS = {
    build: /\b(build|make|create|draw|design|generate|write)\b/i, film: /\b(animation|animate|film|video|motion)\b/i,
    artifact: /\b(artifact|page|site|dashboard|deck|slides|doc)\b/i, web: /\b(search|look up|latest|news|price|find out)\b/i,
    code: /\b(code|script|function|bug|fix|debug|refactor)\b/i, repo: /\b(repo|handoff|commit|push|branch|github)\b/i,
    resume: /\b(resume|continue|where we left|pick up)\b/i, explain: /\b(explain|why|how does|what is)\b/i,
    edit: /\b(edit|change|update|rename|tweak)\b/i, recall: /\b(show|pull up|recall|find)\b.*\b(my|the)\b/i,
  };
  const verbsOf = text => Object.keys(VERBS).filter(k => VERBS[k].test(text || '')).join(' ');
  // Same kinds as logger/score.js
  function kind(verbs, first) {
    const v = new Set((verbs || '').split(' ').filter(Boolean));
    if (v.has('build') || v.has('film')) return v.has('film') ? 'motion' : 'build';
    if (v.has('artifact')) return 'artifact';
    if (v.has('web')) return 'web';
    if (v.has('code')) return 'code';
    if (v.has('repo') || v.has('resume')) return first ? 'repo_open' : 'read';
    if (v.has('recall')) return 'recall';
    return first ? 'short' : 'followup';
  }
  // GO-AHEAD (v2, 2026-12-13 game-dev export): a reply of 1–4 words with no keywords ("yes", "go", "do it"), sent in a
  // chat where an earlier turn asked for real work (build, code, repo...), starts that planned job. Read as a plain
  // follow-up it was priced at ~0.1–0.4 with a top near 1.4, yet such replies cost 2–12.6 points and held 43% of the
  // night's usage. So it takes the size of the plan: the prior of the chat's last task kind, plus its own measured rows.
  const GO_WORDS = 4, PLAN = new Set(['build', 'motion', 'artifact', 'code', 'repo_open', 'read', 'web', 'recall']);
  const isGoAhead = (verbs, first, words) => !first && words !== '' && words != null && +words <= GO_WORDS && kind(verbs, first) === 'followup';
  // Kind of every row with its chat in view: go-aheads get 'goahead' and remember the task (r → {kind, task}).
  function chatKinds(rows) {
    const out = new Map(), by = {};
    for (const r of rows || []) (by[r.chat] = by[r.chat] || []).push(r);
    for (const c of Object.values(by)) {
      let task = null;
      for (const r of c.slice().sort((a, b) => +a.turn - +b.turn || String(a.id).localeCompare(String(b.id)))) {
        const first = String(r.turn) === '1', k = kind(r.verbs, first);
        if (task && isGoAhead(r.verbs, first, r.prompt_words)) out.set(r, { kind: 'goahead', task });
        else { out.set(r, { kind: k, task: null }); if (PLAN.has(k)) task = k; }
      }
    }
    return out;
  }
  // The plan a new prompt would start: the last task kind among this chat's earlier rows, or null.
  const planOf = chatRows => { let t = null; const m = chatKinds(chatRows);
    for (const r of (chatRows || []).slice().sort((a, b) => +a.turn - +b.turn)) { const x = m.get(r); if (x.kind !== 'goahead' && PLAN.has(x.kind)) t = x.kind; } return t; };
  const rowKind = r => kind(r.verbs, String(r.turn) === '1');  // CSV rows hold strings, the userscript's own rows numbers
  // A logged turn with a real cost: no 5-hour reset, not cut short by the next send.
  const usable = r => r && r.cost !== '' && r.cost != null && !isNaN(+r.cost) && String(r.reset) === '0' && !/\bcut=1\b/.test(r.tags || '');
  // TRUSTED (2026-12-12): only measurements we are confident in teach the model or count on the site. Besides usable:
  // logger v0.1.2+ (earlier versions dropped quick sends, read a flat 38k chat size and 1 step, and had their costs
  // repaired afterwards), read from claude.ai's conversation data (src=api, not the rougher page fallback), no usage
  // from another chat or device in the same minutes (other_usage=0), and the whole reply seen (no part=1).
  const verAtLeast = (v, min) => { const a = String(v || '0').split('.').map(Number), b = min.split('.').map(Number);
    for (let i = 0; i < 3; i++) { if ((a[i] || 0) !== b[i]) return (a[i] || 0) > b[i]; } return true; };
  const WHY = {  // why a measured row is left out, checked in this order
    old: r => !verAtLeast(r.v, '0.1.2'), page: r => !/\bsrc=api\b/.test(r.tags || ''),
    other: r => String(r.other_usage) === '1', part: r => /\bpart=1\b/.test(r.tags || ''),
  };
  const whyNot = r => !usable(r) ? 'unusable' : Object.keys(WHY).find(k => WHY[k](r)) || null;
  const trusted = r => whyNot(r) === null;
  const pct = (s, p) => { if (!s.length) return null; const i = (s.length - 1) * p, a = Math.floor(i), b = Math.ceil(i); return s[a] + (s[b] - s[a]) * (i - a); };
  // f: {verbs, first, ctxK, words?, plan?} or {kind, first, ctxK}. plan = the chat's last task kind (planOf). rows:
  // logger.csv rows. Returns {pct, lo, hi, kind, n, chat, plan}.
  function predict(f, rows) {
    const plan = f.kind === 'goahead' ? (f.plan || 'build') : f.kind ? null : PLAN.has(f.plan) && isGoAhead(f.verbs, f.first, f.words) ? f.plan : null;
    const k = plan ? 'goahead' : f.kind || kind(f.verbs, f.first);
    const m = k === 'goahead' ? chatKinds(rows || []) : null;
    const own = (rows || []).filter(r => trusted(r) && (m ? (m.get(r) || {}).kind === k : rowKind(r) === k)).map(r => +r.cost).sort((a, b) => a - b);
    const n = own.length, w = n / (n + K);
    const chat = !f.first && +f.ctxK > 40 ? 0.004 * (+f.ctxK - 40) : 0;  // long-chat add-on, prior only (own turns already include it)
    const P = PRIORS[plan || k].map(x => x + chat);  // a go-ahead starts from the plan's prior
    const mix = (prior, p) => n ? (1 - w) * prior + w * pct(own, p) : prior;
    let est = mix(P[0], 0.5), lo = mix(P[1], 0.2), hi = mix(P[2], 0.8);
    if (n) { const m = pct(own, 0.5); lo = Math.min(lo, m); hi = Math.max(hi, m); }  // the range always covers your own typical turn
    lo = Math.max(0, Math.min(lo, est - 0.1)); hi = Math.max(hi, est + 0.1);
    const r2 = x => +x.toFixed(2);
    if (plan && n) hi = Math.max(hi, P[2], pct(own, 0.8));  // never below the plan's own top: big jobs are the point
    return { pct: r2(est), lo: r2(lo), hi: r2(hi), kind: k, n, chat: r2(chat), plan };
  }
  // LIVE estimate (v0.5.0): once the reply is running, the steps taken so far say far more than the prompt's words.
  // A reply with no tool call yet is a light turn; each tool call moves it up a band. Priors per band = 20th/50th/80th
  // percentile of logger.csv turns (src=api, clean, 41 rows, 2026-12-12) whose FINAL step count reached that band;
  // own rows take over as they pile up (same n/(n+K) blend). sofar = token-priced cost so far (or null).
  const LIVE_PRIORS = {  // steps so far (1 = no tool call yet): [estimate, low, high]
    1: [0.12, 0.05, 0.25], 2: [1.1, 0.4, 1.5], 3: [1.3, 0.8, 1.7], 4: [1.4, 1.1, 1.7], 8: [2.6, 1.4, 3.3],
  };
  const band = k => k >= 8 ? 8 : k >= 4 ? 4 : k >= 3 ? 3 : k >= 2 ? 2 : 1;
  function live(k, rows, sofar) {
    const b = band(k), P = LIVE_PRIORS[b];
    const own = (rows || []).filter(r => trusted(r) && (b === 1 ? +r.steps_est === 1 : +r.steps_est >= b))
      .map(r => +r.cost).sort((x, y) => x - y);
    const n = own.length, w = n / (n + K), mix = (prior, p) => n ? (1 - w) * prior + w * pct(own, p) : prior;
    let est = mix(P[0], 0.5), lo = mix(P[1], 0.2), hi = mix(P[2], 0.8);
    if (sofar != null && isFinite(sofar)) { lo = Math.max(lo, sofar); est = Math.max(est, sofar * 1.2); hi = Math.max(hi, est + 0.2); }  // can't cost less than it has already
    lo = Math.max(0, Math.min(lo, est - 0.05)); hi = Math.max(hi, est + 0.1);
    const r2 = x => +x.toFixed(2);
    return { pct: r2(est), lo: r2(lo), hi: r2(hi), kind: b === 1 ? 'light' : 'tool', steps: k, n };
  }
  // From the prompt text itself (the page's Try-it box). Nothing is kept.
  const fromPrompt = (text, opts, rows) => predict({ verbs: verbsOf(text), first: !(opts && opts.followup), ctxK: (opts && opts.ctxK) || 0,
    words: String(text || '').split(/\s+/).filter(Boolean).length, plan: opts && opts.plan }, rows);
  return { MODEL_V, K, PRIORS, KINDS, NAMES, VERBS, verbsOf, kind, rowKind, usable, predict, fromPrompt, LIVE_PRIORS, live, trusted, whyNot,
    GO_WORDS, PLAN, isGoAhead, chatKinds, planOf };
});
