// Duet ETA model: predicts how long a claude.ai reply takes (seconds), before the prompt is sent.
// One source for the userscript (copied in by tools/sync.js), tools/fit.js (node) and index.html (browser).
// Method: each prompt gets a KIND from fixed keywords. The ETA for a kind starts from a prior (measured on
// Duet's logged turns) and moves toward this user's own past turns of that kind as they pile up
// (shrinkage on the log scale: weight n/(n+K)). The range is the 20th–80th percentile, blended the same way.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EtaModel = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MODEL_V = '2';  // v2 (2026-12-12): priors refit on the usage logger's 125 clean turns; steps priors for the live ETA
  const K = 4;  // own turns needed before they outweigh the prior
  // Priors, seconds: [median, 20th pct, 80th pct]. v2: kinds with 10+ clean turns in the usage logger's data
  // (browser-calibration/logger.csv, 2026-12-12, reply time = secs − the 3 s quiet wait, cut/part rows left out) are
  // refit from it; the rest keep the v1 guesses (n in brackets). One person, Opus 5.5, mostly Duet-building chats.
  const PRIORS = {
    film:  [540, 300, 900],   // whole animation / video build (v1; n=1)
    build: [150, 60, 450],    // make/build an artifact, page, doc, deck (v1; n=5: 24/47/177)
    web:   [45, 20, 120],     // search / look up / latest (v1; n=4: 11/13/17, too few)
    repo:  [33, 24, 63],      // clone, read handoff, commit, push (refit, n=15; v1 35/15/100)
    code:  [20, 8, 60],       // (v1; n=1)
    files: [48, 17, 79],      // files attached, little or no text (refit, n=13; v1 30/10/90)
    long:  [25, 8, 70],       // long prompt (60+ words), none of the above (v1; n=1)
    short: [12, 5, 53],       // everything else (refit, n=85; v1 7/3/20)
  };
  // Live ETA (lesson from usage: tool steps decide cost AND time, and they aren't known before send). Once the reply
  // shows its first tool call, the ETA is redone from the step band. Fit on the same 125 turns by steps_est.
  const STEP_PRIORS = { 1: [7, 5, 14], 2: [15, 8, 27], 3: [28, 10, 42], 4: [41, 22, 77], 8: [86, 34, 258] };
  const band = n => (n >= 8 ? 8 : n >= 4 ? 4 : n >= 3 ? 3 : n >= 2 ? 2 : 1);
  const KINDS = Object.keys(PRIORS);
  // Plain names for people (page and box)
  const NAMES = { film: 'Animation or video', build: 'Making something', web: 'Web search', repo: 'Working in a code project',
    code: 'Code', files: 'Files with little text', long: 'Long prompt', short: 'Short question' };
  const VERBS = {
    build: /\b(build|make|create|draw|design|generate|write)\b/i, film: /\b(animation|animate|film|video|motion)\b/i,
    artifact: /\b(artifact|page|site|dashboard|deck|slides|doc)\b/i, web: /\b(search|look up|latest|news|price|find out)\b/i,
    code: /\b(code|script|function|bug|fix|debug|refactor)\b/i, repo: /\b(repo|handoff|commit|push|branch|github)\b/i,
    resume: /\b(resume|continue|where we left|pick up)\b/i, explain: /\b(explain|why|how does|what is)\b/i,
    edit: /\b(edit|change|update|rename|tweak)\b/i, recall: /\b(show|pull up|recall|find)\b.*\b(my|the)\b/i,
  };
  function features(text, attachments) {
    text = text || '';
    return {
      prompt_chars: text.length, prompt_words: text.split(/\s+/).filter(Boolean).length,
      verbs: Object.keys(VERBS).filter(k => VERBS[k].test(text)).join(' '),
      has_url: /https?:\/\//.test(text) ? 1 : 0, question: /\?\s*$/.test(text.trim()) ? 1 : 0,
      attachments: +attachments || 0,
    };
  }
  function kind(f) {
    const v = (f.verbs || '').split(' ');
    const has = k => v.includes(k);
    if (has('film') && (has('build') || has('artifact'))) return 'film';
    if (has('build') && (has('artifact') || +f.prompt_words >= 8)) return 'build';
    if (has('web')) return 'web';
    if (has('repo') || has('resume')) return 'repo';
    if (has('code')) return 'code';
    if (+f.attachments > 0 && +f.prompt_words < 8) return 'files';
    if (+f.prompt_words >= 60) return 'long';
    return 'short';
  }
  const pct = (s, p) => { if (!s.length) return null; const i = (s.length - 1) * p, a = Math.floor(i), b = Math.ceil(i); return s[a] + (s[b] - s[a]) * (i - a); };
  // usable = a clean timing: reply seen streaming, not cut by another send, tab not hidden (hidden tabs throttle the
  // timer), and, for logger rows, eta_ok=1 (lesson from usage: only trusted rows feed the model and the score).
  const usable = r => r && +r.secs > 0 && !/\b(cut|hidden|nostream)=1\b/.test(r.tags || '') && (r.ok == null || String(r.ok) === '1');
  const blend = (P, own) => {
    const n = own.length, w = n / (n + K), L = P.map(Math.log);
    const mix = (prior, p) => n ? Math.exp((1 - w) * prior + w * pct(own, p)) : Math.exp(prior);
    let eta = mix(L[0], 0.5), lo = mix(L[1], 0.2), hi = mix(L[2], 0.8);
    lo = Math.min(lo, eta * 0.8); hi = Math.max(hi, eta * 1.25);  // never a zero-width range
    return { eta: Math.round(eta), lo: Math.round(lo), hi: Math.round(hi), n };
  };
  // rows: past rows (objects with kind, secs, tags, optional ok). Returns {eta, lo, hi, kind, n}.
  function predict(f, rows) {
    const k = f.kind || kind(f);
    const own = (rows || []).filter(r => usable(r) && (r.kind || kind(r)) === k).map(r => Math.log(+r.secs)).sort((a, b) => a - b);
    return { ...blend(PRIORS[k], own), kind: k };
  }
  // Live ETA once n tool steps are known (n = tool calls + 1). rows: past rows with steps. Never below the time already gone.
  function live(n, rows, elapsed) {
    const b = band(+n || 1);
    const own = (rows || []).filter(r => usable(r) && band(+r.steps || 1) === b).map(r => Math.log(+r.secs)).sort((a, b) => a - b);
    const p = blend(STEP_PRIORS[b], own), e = +elapsed || 0;
    return { eta: Math.max(p.eta, Math.round(e)), lo: Math.max(p.lo, Math.round(e)), hi: Math.max(p.hi, Math.round(e) + 1), band: b, n: p.n };
  }
  // Claude often states an ETA in its reply ("ETA ~3 min", "ETA: 2–4 minutes"). Returns seconds (midpoint) or ''.
  function statedEta(text) {
    const m = /\bETA\b[^0-9\n]{0,24}(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(s|secs?|seconds?|m|mins?|minutes?)\b/i.exec(text || '');
    if (!m) return '';
    const a = +m[1], b = m[2] ? +m[2] : a, unit = /^m/i.test(m[3]) ? 60 : 1;
    return Math.round((a + b) / 2 * unit);
  }
  // Score rows as logged live (eta_lo/eta_hi were fixed at send time). Rows: {secs, eta_s, eta_lo, eta_hi, tags, ok}.
  function score(rows) {
    const u = (rows || []).filter(r => usable(r) && r.eta_s !== '' && r.eta_s != null);
    const inr = u.filter(r => +r.secs >= +r.eta_lo && +r.secs <= +r.eta_hi).length;
    const errs = u.map(r => Math.abs(+r.secs - +r.eta_s)).sort((a, b) => a - b);
    const ratio = u.map(r => Math.abs(Math.log(+r.secs / Math.max(1, +r.eta_s)))).sort((a, b) => a - b);
    return { n: u.length, in_range: u.length ? inr / u.length : null, median_err_s: pct(errs, 0.5),
      median_factor: ratio.length ? Math.exp(pct(ratio, 0.5)) : null };
  }
  return { MODEL_V, PRIORS, STEP_PRIORS, KINDS, NAMES, VERBS, features, kind, predict, live, band, statedEta, score, usable };
});
