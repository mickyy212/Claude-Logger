// ==UserScript==
// @name         Duet ETA tracker
// @namespace    duet-eta
// @version      0.2.0
// @updateURL    https://raw.githubusercontent.com/mickyy212/Duet-ETA/main/eta-tracker.user.js
// @downloadURL  https://raw.githubusercontent.com/mickyy212/Duet-ETA/main/eta-tracker.user.js
// @description  Predicts how long each claude.ai reply will take (ETA) when you send it, then logs the real time. No Claude steps, no usage, no prompt text stored.
// @match        https://claude.ai/*
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_download
// ==/UserScript==
// Sister of the Duet usage logger (github.com/mickyy212/Duet-). Rows hold numbers and fixed keywords only;
// export them with the CSV button and merge into data/eta.csv with tools/import.js.

(() => {
  'use strict';
  const V = '0.2.0';
  const START_CTX_K = 38;
  const QUIET_MS = 3000;            // reply is done once streaming has stayed off this long
  const COLS = ['id', 'v', 'mv', 'date', 'time', 'chat', 'turn', 'model', 'ctx_k', 'pause_min', 'cold', 'kind', 'verbs',
    'prompt_chars', 'prompt_words', 'has_url', 'question', 'attachments', 'eta_s', 'eta_lo', 'eta_hi', 'eta_n',
    'first_s', 'secs', 'steps', 'reply_chars', 'artifact', 'stated_eta_s', 'in_range', 'err_s', 'tags'];

  // MODEL-START (copied from eta-model.js by tools/sync.js: do not edit here)
  const EtaModel = (function () {
    const module = { exports: {} };
    // Duet ETA model: predicts how long a claude.ai reply takes (seconds), before the prompt is sent.
    // One source for the userscript (copied in by tools/sync.js), tools/fit.js (node) and index.html (browser).
    // Method: each prompt gets a KIND from fixed keywords. The ETA for a kind starts from a prior (measured on
    // Duet's logged turns) and moves toward this user's own past turns of that kind as they pile up
    // (shrinkage on the log scale: weight n/(n+K)). The range is the 20th–80th percentile, blended the same way.
    (function (root, factory) {
      module.exports = factory();
    })(typeof self !== 'undefined' ? self : this, function () {
      const MODEL_V = '1';
      const K = 4;  // own turns needed before they outweigh the prior
      // Priors, seconds: [median, 20th pct, 80th pct]. From Duet's logger + calibration units (2026-12-11/12).
      const PRIORS = {
        film:  [540, 300, 900],   // whole animation / video build
        build: [150, 60, 450],    // make/build an artifact, page, doc, deck
        web:   [45, 20, 120],     // search / look up / latest
        repo:  [35, 15, 100],     // clone, read handoff, commit, push
        code:  [20, 8, 60],
        files: [30, 10, 90],      // files attached, little or no text
        long:  [25, 8, 70],       // long prompt (60+ words), none of the above
        short: [7, 3, 20],        // everything else
      };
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
      const usable = r => r && +r.secs > 0 && !/\bcut=1\b/.test(r.tags || '');
      // rows: past rows (objects with kind, secs, tags). Returns {eta, lo, hi, kind, n}.
      function predict(f, rows) {
        const k = f.kind || kind(f);
        const own = (rows || []).filter(r => usable(r) && (r.kind || kind(r)) === k).map(r => Math.log(+r.secs)).sort((a, b) => a - b);
        const n = own.length, w = n / (n + K), P = PRIORS[k].map(Math.log);
        const mix = (prior, p) => n ? Math.exp((1 - w) * prior + w * pct(own, p)) : Math.exp(prior);
        let eta = mix(P[0], 0.5), lo = mix(P[1], 0.2), hi = mix(P[2], 0.8);
        lo = Math.min(lo, eta * 0.8); hi = Math.max(hi, eta * 1.25);  // never a zero-width range
        return { eta: Math.round(eta), lo: Math.round(lo), hi: Math.round(hi), kind: k, n };
      }
      // Claude often states an ETA in its reply ("ETA ~3 min", "ETA: 2–4 minutes"). Returns seconds (midpoint) or ''.
      function statedEta(text) {
        const m = /\bETA\b[^0-9\n]{0,24}(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(s|secs?|seconds?|m|mins?|minutes?)\b/i.exec(text || '');
        if (!m) return '';
        const a = +m[1], b = m[2] ? +m[2] : a, unit = /^m/i.test(m[3]) ? 60 : 1;
        return Math.round((a + b) / 2 * unit);
      }
      // Score rows as logged live (eta_lo/eta_hi were fixed at send time).
      function score(rows) {
        const u = (rows || []).filter(r => usable(r) && r.eta_s !== '' && r.eta_s != null);
        const inr = u.filter(r => +r.secs >= +r.eta_lo && +r.secs <= +r.eta_hi).length;
        const errs = u.map(r => Math.abs(+r.secs - +r.eta_s)).sort((a, b) => a - b);
        const ratio = u.map(r => Math.abs(Math.log(+r.secs / Math.max(1, +r.eta_s)))).sort((a, b) => a - b);
        return { n: u.length, in_range: u.length ? inr / u.length : null, median_err_s: pct(errs, 0.5),
          median_factor: ratio.length ? Math.exp(pct(ratio, 0.5)) : null };
      }
      return { MODEL_V, PRIORS, KINDS, NAMES, VERBS, features, kind, predict, statedEta, score, usable };
    });
    return module.exports;
  })();
  // MODEL-END

  const get = (k, d) => { try { return GM_getValue(k, d); } catch { return d; } };
  const set = (k, v) => { try { GM_setValue(k, v); } catch {} };
  const rows = () => get('rows', []);
  const state = get('state', { lastSend: {}, turns: {} });
  const saveState = () => set('state', state);

  // ---------- page ----------
  const chatId = () => (location.pathname.match(/\/chat\/([\w-]+)/) || [])[1] || 'new';
  const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(36).slice(0, 6); };
  const EDIT = 'div.ProseMirror[contenteditable="true"], [contenteditable="true"][role="textbox"], [contenteditable="true"], textarea';
  const shown = el => !!(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  const composer = hint => {
    const a = (hint && hint.closest && hint.closest(EDIT)) || (document.activeElement && document.activeElement.closest && document.activeElement.closest(EDIT));
    if (a) return a;
    const all = [...document.querySelectorAll(EDIT)].filter(shown);
    const send = document.querySelector('button[aria-label*="Send" i]');
    const near = send && all.find(el => { const f = send.closest('fieldset, form'); return f && f.contains(el); });
    return near || all.sort((x, y) => y.clientWidth * y.clientHeight - x.clientWidth * x.clientHeight)[0] || null;
  };
  const streaming = () => !!document.querySelector('button[aria-label*="Stop" i], [data-is-streaming="true"]');
  const model = () => {
    const b = document.querySelector('[data-testid="model-selector-dropdown"], button[aria-label*="model" i]');
    return b ? b.innerText.trim().replace(/[^\w. -]/g, '').slice(0, 30) : '';
  };
  const attachments = box => {
    if (!box) return 0;
    const form = box.closest('fieldset, form') || box.parentElement?.parentElement?.parentElement;
    return form ? form.querySelectorAll('[data-testid*="file" i], [data-testid*="attachment" i], img[alt]').length : 0;
  };
  const replies = () => document.querySelectorAll('[data-is-streaming], .font-claude-message, [data-testid="assistant-message"]');

  // ---------- claude.ai's conversation data: chat size, tool steps, reply text ----------
  let org = get('org', null);
  async function getOrg() {
    if (org) return org;
    const list = await (await fetch('/api/organizations', { credentials: 'include' })).json();
    const pick = list.find(o => (o.capabilities || []).includes('chat')) || list[0];
    org = pick && pick.uuid; set('org', org); return org;
  }
  async function convStats() {
    try {
      const id = chatId(); if (id === 'new') return null;
      const r = await fetch(`/api/organizations/${await getOrg()}/chat_conversations/${id}?tree=True&rendering_mode=messages&render_all_tools=true`, { credentials: 'include' });
      if (!r.ok) { if (r.status === 403 || r.status === 404) { org = null; set('org', null); } return null; }
      const j = await r.json(), msgs = j.chat_messages || [];
      let path = msgs; const by = new Map(msgs.map(m => [m.uuid, m]));
      if (j.current_leaf_message_uuid && by.has(j.current_leaf_message_uuid)) {
        path = []; let m = by.get(j.current_leaf_message_uuid), g = 0;
        while (m && g++ < 5000) { path.unshift(m); m = by.get(m.parent_message_uuid); }
      }
      const last = path[path.length - 1]; if (!last || last.sender !== 'assistant') return null;
      const size = m => JSON.stringify(m.content ?? m.text ?? '').length + (m.attachments ? JSON.stringify(m.attachments).length : 0);
      const blocks = Array.isArray(last.content) ? last.content : [];
      const text = blocks.filter(b => b && b.type === 'text').map(b => b.text || '').join('\n') || last.text || '';
      return { ctx: Math.round(START_CTX_K + path.slice(0, -2).reduce((n, m) => n + size(m), 0) / 4000),
        steps: blocks.filter(b => b && b.type === 'tool_use').length + 1, chars: text.length, text };
    } catch { return null; }
  }

  // ---------- one turn ----------
  let cur = null;   // the turn being timed
  function onSend(text, attach) {
    if (!text.trim() && !attach) return;
    const t0 = Date.now();
    if (cur) finish(cur, true);   // a send during a reply cuts the running turn
    const f = EtaModel.features(text, attach), p = EtaModel.predict(f, rows());
    const chat = hash(chatId()), prev = state.lastSend[chat];
    cur = { t0, f, p, chat, pause: prev ? (t0 - prev) / 60000 : '', n0: replies().length, model: model(),
      seen: 0, lastOn: 0, files: !text.trim() };
    console.info(`[Duet ETA ${V}] send: ${f.prompt_words} words, ${attach} file(s), kind ${p.kind}, ETA ${p.eta}s [${p.lo}–${p.hi}] from ${p.n} own turns`);
    paint();
  }
  setInterval(() => {
    const c = cur; if (!c) return;
    const now = Date.now();
    if (streaming()) { if (!c.seen) c.seen = now; c.lastOn = now; }
    else if (c.seen && now - c.lastOn > QUIET_MS) finish(c, false);
    else if (!c.seen && now - c.t0 > 60_000) finish(c, false);   // never saw it stream: give up after a minute
    if (cur === c && now - c.t0 > 60 * 60_000) finish(c, false); // 1-hour cap
    paint();
  }, 250);
  async function finish(c, wasCut) {
    if (cur === c) cur = null;
    const end = wasCut ? Date.now() : (c.lastOn || 0);
    const secs = c.seen ? Math.max(1, Math.round((end - c.t0) / 1000)) : '';
    const first = c.seen ? Math.round((c.seen - c.t0) / 100) / 10 : '';
    if (!wasCut) await new Promise(r => setTimeout(r, 1500));   // let the conversation data catch up
    const cs = wasCut ? null : await convStats();
    const el = replies()[c.n0];
    const replyText = cs ? cs.text : (el ? el.innerText : '');
    const chatNow = hash(chatId());
    state.turns[chatNow] = (state.turns[chatNow] || 0) + 1; state.lastSend[chatNow] = c.t0; saveState();
    const d = new Date(c.t0), p = c.p;
    const row = {
      id: `${d.toISOString().slice(0, 19).replace(/[-:T]/g, '')}-${chatNow}-${state.turns[chatNow]}`, v: V, mv: EtaModel.MODEL_V,
      date: d.toISOString().slice(0, 10), time: d.toTimeString().slice(0, 5), chat: chatNow, turn: state.turns[chatNow],
      model: c.model, ctx_k: cs ? cs.ctx : '', pause_min: c.pause === '' ? '' : c.pause.toFixed(1), cold: c.pause === '' || c.pause > 5 ? 1 : 0,
      kind: p.kind, ...c.f, eta_s: p.eta, eta_lo: p.lo, eta_hi: p.hi, eta_n: p.n,
      first_s: first, secs, steps: cs ? cs.steps : '', reply_chars: cs ? cs.chars : (el ? el.innerText.length : ''),
      artifact: el && el.querySelector('a[href*="/artifact/"], iframe, [data-testid*="artifact" i]') ? 1 : 0,
      stated_eta_s: EtaModel.statedEta(replyText),
      in_range: secs === '' || wasCut ? '' : (secs >= p.lo && secs <= p.hi ? 1 : 0),
      err_s: secs === '' || wasCut ? '' : secs - p.eta,
      tags: [get('tags', ''), wasCut ? 'cut=1' : '', c.files ? 'files_only=1' : '', secs === '' ? 'nostream=1' : '', cs ? 'src=api' : 'src=dom'].filter(Boolean).join(';'),
    };
    const all = rows(); all.push(row); set('rows', all);
    lastRow = row; paint();
  }

  // ---------- send detection (capture phase, before the box is cleared) ----------
  const grab = hint => { const b = composer(hint); return { text: b ? (b.value ?? b.innerText ?? '') : '', attach: attachments(b) }; };
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || !e.target.closest || !e.target.closest(EDIT)) return;
    const g = grab(e.target); onSend(g.text, g.attach);
  }, true);
  document.addEventListener('click', e => {
    const btn = e.target.closest && e.target.closest('button[aria-label*="Send" i]');
    if (btn && !btn.disabled) { const g = grab(); onSend(g.text, g.attach); }
  }, true);

  // ---------- panel ----------
  const fmt = s => s === '' || s == null ? '?' : s < 90 ? `${Math.round(s)}s` : `${Math.floor(s / 60)}m${String(Math.round(s % 60)).padStart(2, '0')}`;
  const csvCell = v => String(v ?? '').replace(/[,\n\r"]/g, ' ');
  const toCsv = list => [COLS.join(','), ...list.map(r => COLS.map(c => csvCell(r[c])).join(','))].join('\n') + '\n';
  function download(name, body) {
    const url = URL.createObjectURL(new Blob([body], { type: 'text/csv' }));
    try { GM_download({ url, name }); } catch { Object.assign(document.createElement('a'), { href: url, download: name }).click(); }
  }
  let panel, lastRow = null, painted = '';
  // v0.1.1: sit just above the usage logger's box (its height changes as it wraps), never on top of it
  function place() {
    if (!panel) return;
    const duet = [...document.querySelectorAll('body > div')].find(d => d !== panel && d.style.position === 'fixed'
      && d.firstElementChild && d.firstElementChild.tagName === 'B' && /^(Usage|Duet)$/.test(d.firstElementChild.textContent));  // v0.1.2: logger box is 'Usage' from v0.1.9
    const r = duet && duet.getBoundingClientRect();
    const bottom = r && r.height ? Math.round(innerHeight - r.top + 5) : 10;
    if (panel.style.bottom !== bottom + 'px') panel.style.bottom = bottom + 'px';
  }
  setInterval(place, 500); addEventListener('resize', place);
  // v0.2.0: import reminder, same rules as the Duet usage box. Saving your rows to your own page is the only step
  // that uses Claude usage, so the box asks only when worth it: 25+ replies since the last CSV, or 5+ and a day. 'later' = 6 h.
  const IMPORT_TURNS = 25, IMPORT_MIN = 5, IMPORT_DAY_MS = 24 * 3600_000, SNOOZE_MS = 6 * 3600_000;
  function importInfo() {
    const n = rows().length;
    let ex = get('exported', null);
    if (!ex || ex.n > n) { ex = { n, at: Date.now(), snooze: 0 }; set('exported', ex); }
    const fresh = n - ex.n, age = Date.now() - ex.at;
    return { fresh, due: (fresh >= IMPORT_TURNS || (fresh >= IMPORT_MIN && age >= IMPORT_DAY_MS)) && Date.now() > (ex.snooze || 0) };
  }
  function paint() {
    if (!document.body) return;
    if (!panel) {
      panel = document.createElement('div');
      panel.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:99999;font:10px/1.3 system-ui;background:#101820;color:#e9eff8;border:1px solid #1a2433;border-radius:6px;padding:3px 6px;opacity:.9;max-width:260px';
      document.body.appendChild(panel);
    }
    let live = '';
    if (cur) {
      const el = (Date.now() - cur.t0) / 1000, p = cur.p, over = el > p.hi;
      live = `<div>ETA <b>${fmt(p.eta)}</b> <span style="opacity:.6">(${fmt(p.lo)}–${fmt(p.hi)}, ${(EtaModel.NAMES[p.kind] || p.kind).toLowerCase()})</span> · <span style="color:${over ? '#ff6b5e' : '#5ef0ff'}">${fmt(el)}</span></div>`;
    } else if (lastRow) {
      const r = lastRow, ok = r.in_range === 1 ? '<span style="color:#5dffb0">in range</span>' : r.in_range === 0 ? '<span style="color:#ff6b5e">out of range</span>' : '';
      live = `<div>last: <b>${fmt(r.secs)}</b> vs ETA ${fmt(r.eta_s)} ${ok}${r.stated_eta_s !== '' ? ` <span style="opacity:.6">· Claude said ${fmt(r.stated_eta_s)}</span>` : ''}</div>`;
    }
    const im = importInfo();
    const rem = im.due ? `<div style="color:#ffb547;margin-top:2px">Import due: ${im.fresh} new replies. Click <b>CSV</b>, then in a fresh chat say "import my ETA export". <button data-eta="later">later</button></div>` : '';
    const html = `<b>ETA</b> <span style="opacity:.5">v${V}</span> <span style="opacity:.6">· ${rows().length} rows · ${im.fresh} since export</span>${live}${rem}
      <div style="margin-top:2px;display:flex;gap:3px"><button data-eta="csv">CSV</button><button data-eta="tags">tags</button><button data-eta="clear">clear</button></div>`;
    place();
    if (html === painted) return; painted = html;
    panel.innerHTML = html;
    panel.querySelectorAll('button').forEach(b => { b.style.cssText = 'font:9px system-ui;padding:0 4px;border-radius:4px;border:0;cursor:pointer'; });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-eta]'); if (!b || !panel || !panel.contains(b)) return;
    if (b.dataset.eta === 'csv') { download(`duet-eta-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows())); set('exported', { n: rows().length, at: Date.now(), snooze: 0 }); }
    if (b.dataset.eta === 'later') { const ex = get('exported', {}); ex.snooze = Date.now() + SNOOZE_MS; set('exported', ex); }
    if (b.dataset.eta === 'tags') {
      const t = prompt('Tags for the next rows, key=value;… (e.g. effort=high;mode=research)', get('tags', ''));
      if (t != null) set('tags', t.split(';').filter(x => /^[\w-]+=[\w.-]+$/.test(x.trim())).join(';'));
    }
    if (b.dataset.eta === 'clear' && confirm('Delete all ETA rows from this browser? Export the CSV first.')) set('rows', []);
    painted = ''; paint();
  }, true);
  console.info(`[Duet ETA ${V}] loaded`);
  paint();
})();
