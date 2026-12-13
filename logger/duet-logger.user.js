// ==UserScript==
// @name         Duet usage logger
// @namespace    duet
// @version      0.8.0
// @updateURL    https://raw.githubusercontent.com/mickyy212/Claude-Logger/main/logger/duet-logger.user.js
// @downloadURL  https://raw.githubusercontent.com/mickyy212/Claude-Logger/main/logger/duet-logger.user.js
// @description  Logs the cost of every claude.ai prompt (5h and weekly usage before/after, chat size, pause, steps, reply size) and every weekly tick. No Claude steps, no usage.
// @match        https://claude.ai/*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_download
// @grant        GM_setClipboard
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      raw.githubusercontent.com
// ==/UserScript==
// Phase 1 of predictive-system-plan.md. Prompt TEXT stays in this browser (GM storage) for
// nearest-prompt matching later; the CSV export holds numbers and fixed keywords only and is
// what goes to the repo (browser-calibration/logger.csv via logger/import.js).

(() => {
  'use strict';
  // ---------- v0.5.3: network hook, installed at document-start ----------
  // v0.5.2 wrapped fetch at document-idle and read only URLs named /completion: on real claude.ai it never saw a
  // stream (export 12 Dec 14:45: livesrc=stream on 0 of 4 rows). Likely the page had already kept its own copy of
  // fetch, or the reply comes another way. Now: the hook runs before the page's scripts, wraps fetch AND
  // XMLHttpRequest (and notes EventSource/WebSocket), and reads ANY same-origin text/event-stream response.
  // Diagnostics go into the row's tags, with no text: request paths with every id or odd segment replaced by X
  // (net1..net4), whether the page's fetch was still ours at send (hook=), and what the stream parser saw (sse_*).
  const stream = { t0: 0, tools: 0, outChars: 0, done: true, seen: 0, ev: 0, types: new Set(), blk: new Set() };
  const netLog = [];  // { t, how, m, path, ct }
  let hookState = 'off', hookedFetch = null;
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const safePath = url => {
    try {
      const u = new URL(url, location.href);
      if (u.host !== location.host) return 'ext';
      // v0.5.4: hyphenated words (cdn-cgi) and v1-style versions are kept; anything with other digits stays X
      return u.pathname.split('/').filter(Boolean).map(g => /^[a-z][a-z_-]{0,29}$/.test(g) ? g.replace(/-/g, '_') : /^v\d{1,2}$/.test(g) ? g : 'X').join('.').slice(0, 120) || 'root';
    } catch { return 'bad'; }
  };
  const ctKind = ct => !ct ? 'none' : /event-stream/i.test(ct) ? 'sse' : /json/i.test(ct) ? 'json' : /^text\//i.test(ct) ? 'text' : 'bin';
  const note = (how, m, url, ct) => { netLog.push({ t: Date.now(), how, m: (m || 'GET').toUpperCase(), path: safePath(url), ct }); if (netLog.length > 400) netLog.splice(0, 100); };
  const word = x => String(x || '').toLowerCase().replace(/[^a-z_]/g, '').slice(0, 30);
  function sseLine(line) {
    line = line.trim(); if (!line.startsWith('data:')) return;
    let ev; try { ev = JSON.parse(line.slice(5)); } catch { return; }
    stream.ev++; if (ev && ev.type && stream.types.size < 12) stream.types.add(word(ev.type));
    const cb = ev && ev.content_block;
    if (cb && cb.type && stream.blk.size < 12) stream.blk.add(word(cb.type));
    if (ev.type === 'content_block_start' && cb && /tool_use$/.test(cb.type || '')) { stream.tools++; stream.seen++; }
    else if (ev.type === 'content_block_delta' && ev.delta) stream.outChars += (ev.delta.text || ev.delta.thinking || ev.delta.partial_json || '').length;
  }
  const startStream = () => Object.assign(stream, { t0: Date.now(), tools: 0, outChars: 0, done: false, ev: 0, types: new Set(), blk: new Set() });
  async function readStream(r) {
    try {
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.indexOf('\n')) >= 0) { sseLine(buf.slice(0, i)); buf = buf.slice(i + 1); }
      }
    } catch { } finally { stream.done = true; }
  }
  // v0.5.5: export 15:15 (first v0.5.4 rows) showed the reply goes out as a POST to claudeai_rpc, content type sse on
  // some turns and bin on others (the web tool turn), and the sse parser found no tool (sse_ev 0-1). So every
  // same-origin claudeai_rpc response is now read as raw bytes, whatever its type: tool calls are counted as
  // distinct tool-use ids (toolu_/srvtoolu_, which appear in JSON and in protobuf alike), with the word tool_use
  // as a fallback. Tags (counts and shape only, no text): rpc=responses read, rpc_kb, rpc_fr=Connect-style frames
  // (1 flag byte + 4-byte length), rpc_f0=first byte, rpc_ids, rpc_kw, rpc_s=seconds to the first tool seen.
  // v0.5.6: export 15:23 showed the rpc reply is text (first byte 'd', type bin, no frames) with no toolu_ ids and no
  // tool_use word even on a web tool turn. So its format is learned: data:/event: lines and bare JSON lines are
  // parsed, and the row gets the distinct event names (rpc_ev), JSON type values at any depth (rpc_types) and
  // top-level keys (rpc_keys), fixed words only via word(), plus the shape of the first 12 chars (rpc_shape: letters
  // a, digits 9). An event whose types mention tool and whose own type reads like a start counts as a tool call.
  const rpc = { t0: 0, n: 0, bytes: 0, frames: 0, f0: '', ids: new Set(), kw: 0, firstTool: 0, cts: new Set(), evs: new Set(), types: new Set(), keys: new Set(), shape: '', lines: 0, json: 0, starts: 0, b64: 0, bj: 0, dshape: '' };
  const shapeOf = x => x.slice(0, 12).replace(/[A-Za-z]/g, 'a').replace(/[0-9]/g, '9').replace(/\s/g, '_').replace(/[^a9_:{}\[\]",.-]/g, 'x');
  const shapeTag = x => x.replace(/[^\w.-]/g, m => ({ ':': 'c', '{': 'o', '}': 'O', '[': 'b', ']': 'B', '"': 'q', ',': 'm' })[m] || 'x');
  const add12 = (set, w) => { if (w && set.size < 12) set.add(w); };
  function rpcJson(o) {
    rpc.json++;
    if (o && typeof o === 'object' && !Array.isArray(o)) for (const k of Object.keys(o).slice(0, 20)) add12(rpc.keys, word(k));
    const found = [];
    const walk = (v, d) => {
      if (!v || typeof v !== 'object' || d > 4) return;
      if (typeof v.type === 'string') { const w = word(v.type); add12(rpc.types, w); found.push(w); }
      for (const k in v) if (v[k] && typeof v[k] === 'object') walk(v[k], d + 1);
    };
    walk(o, 0);
    const own = o && typeof o.type === 'string' ? word(o.type) : '';
    if (found.some(w => /tool/.test(w) && !/result/.test(w)) && /start|begin|creat|add/.test(own)) { rpc.starts++; if (!rpc.firstTool) rpc.firstTool = Date.now(); }
  }
  // v0.5.7: export 15:28 (first v0.5.6 rows): ~30 data: lines per reply, none JSON, each starting with letters
  // (rpc_shape aaaac_aaaaaa), so the payload looks base64-encoded. A non-JSON data: body is now base64-decoded
  // (standard or url-safe); decoded JSON is parsed as above, anything else is scanned for tool ids / tool_use and
  // its shape kept (rpc_dshape). rpc_b64 = lines decoded, rpc_bj = of those, JSON.
  function b64(x) {
    try {
      x = x.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/'); if (!/^[A-Za-z0-9+/]+=*$/.test(x) || x.length < 4) return null;
      while (x.length % 4) x += '=';
      const bin = atob(x), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return new TextDecoder('utf-8', { fatal: false }).decode(u);
    } catch { return null; }
  }
  function rpcText(t) {
    for (const m of t.match(ID_RE) || []) { if (!allIds.has(m)) rpc.ids.add(m); allIds.add(m); }
    rpc.kw += (t.match(KW_RE) || []).length;
  }
  function rpcLine(line) {
    line = line.trim(); if (!line) return; rpc.lines++;
    if (line.startsWith('event:')) { add12(rpc.evs, word(line.slice(6))); return; }
    const body = line.startsWith('data:') ? line.slice(5).trim() : line;
    if (body[0] === '{' || body[0] === '[') { try { rpcJson(JSON.parse(body)); } catch { } return; }
    const d = b64(body); if (d == null) return;
    rpc.b64++; if (!rpc.dshape) rpc.dshape = shapeOf(d);
    const before = rpcTools();
    rpcText(d);
    const j = d.trim();
    if (j[0] === '{' || j[0] === '[') { try { rpcJson(JSON.parse(j)); rpc.bj++; } catch { } }
    if (!rpc.firstTool && rpcTools() > before) rpc.firstTool = Date.now();
  }
  const allIds = new Set();  // every tool id seen on this page: a reloaded chat history repeats old ids, which don't count
  const ID_RE = /(?:srv)?toolu_[A-Za-z0-9]{8,}/g, KW_RE = /tool_use(?!_id)/g;
  const rpcTools = () => Math.max(rpc.ids.size, rpc.starts);
  const globalRpc = () => rpc;  // the word alone (rpc_kw) is only a diagnostic: history text can hold it too
  async function readRpc(r, ct) {
    rpc.n++; rpc.cts.add(ct);
    try {
      const rd = r.body.getReader(), dec = new TextDecoder('utf-8', { fatal: false });
      let tail = '', pend = new Uint8Array(0), framed = null, lb = '';
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        if (!value || !value.length) continue;
        if (!rpc.f0) rpc.f0 = value[0].toString(16).padStart(2, '0');
        rpc.bytes += value.length;
        // Connect-style framing check: walk 5-byte headers while they stay consistent
        if (framed !== false) {
          const b = new Uint8Array(pend.length + value.length); b.set(pend); b.set(value, pend.length);
          let i = 0;
          while (b.length - i >= 5) {
            const flag = b[i], len = ((b[i + 1] << 24) | (b[i + 2] << 16) | (b[i + 3] << 8) | b[i + 4]) >>> 0;
            if ((flag & 0xfc) !== 0 || len > 8e6) { framed = false; break; }
            if (b.length - i - 5 < len) break;
            framed = true; rpc.frames++; i += 5 + len;
          }
          pend = framed === false ? new Uint8Array(0) : b.slice(i);
        }
        const txt = dec.decode(value, { stream: true }), s = tail + txt;
        if (!rpc.shape) rpc.shape = shapeOf(txt);
        const before = rpcTools();
        lb += txt; let nl; while ((nl = lb.indexOf('\n')) >= 0) { rpcLine(lb.slice(0, nl)); lb = lb.slice(nl + 1); }
        if (lb.length > 2e6) lb = '';
        for (const m of s.match(ID_RE) || []) { if (!allIds.has(m)) rpc.ids.add(m); allIds.add(m); }
        for (const m of s.matchAll(KW_RE)) if (m.index + m[0].length > tail.length) rpc.kw++;
        if (!rpc.firstTool && rpcTools() > before) rpc.firstTool = Date.now();
        tail = s.slice(-40);
      }
      if (lb.trim()) rpcLine(lb);
    } catch { }
  }
  const startRpc = () => Object.assign(rpc, { t0: Date.now(), n: 0, bytes: 0, frames: 0, f0: '', ids: new Set(), kw: 0, firstTool: 0, cts: new Set(), evs: new Set(), types: new Set(), keys: new Set(), shape: '', lines: 0, json: 0, starts: 0, b64: 0, bj: 0, dshape: '' });
  // v0.5.4: export 14:57 (first v0.5.3 rows) showed hook=lost on every row and no reply request at all, only
  // telemetry (event_logging, rum): something replaces window.fetch after us and the reply goes another way.
  // So: (1) any window's fetch can be wrapped, and nested wrappers note a request once (depth guard);
  // (2) window.fetch is re-wrapped whenever it stops being ours (rewrap=n); (3) a fetch taken from a same-origin
  // iframe is wrapped too (how=ifr); (4) the browser's own resource list (PerformanceObserver) names every request
  // this page made, whatever fetch it used (res1..res4), so the reply request shows up even if no hook sees it;
  // (5) Workers and a service worker are noted (wk=, sw=).
  let depth = 0, rewraps = 0;
  function wrapFetch(win, how) {
    try {
      const orig = win.fetch; if (!orig || orig.__duet) return orig && orig.__duet ? orig : null;
      const wrapped = function (input, init) {
        if (depth > 0) return orig.apply(this, arguments);
        depth++; let p;
        try { p = orig.apply(this, arguments); } finally { depth--; }
        try {
          const url = typeof input === 'string' ? input : (input && input.url) || String(input || '');
          const m = (init && init.method) || (input && input.method) || 'GET';
          Promise.resolve(p).then(r => {
            try {
              const ct = ctKind(r && r.headers && r.headers.get('content-type'));
              note(how, m, url, ct);
              const sp = safePath(url);
              if (ct === 'sse' && r.ok && r.body && sp !== 'ext') { startStream(); readStream(r.clone()); }
              if (/^claudeai_rpc\./.test(sp) && r.ok && r.body) readRpc(r.clone(), ct);  // counts into this turn (startRpc at send)
            } catch { }
          }).catch(() => { });
        } catch { }
        return p;
      };
      wrapped.__duet = true; win.fetch = wrapped; return wrapped;
    } catch (e) { return null; }
  }
  hookedFetch = wrapFetch(W, 'fetch'); if (hookedFetch) hookState = 'ok';
  const rewrapCheck = () => { try { if (hookState === 'ok' && W.fetch && !W.fetch.__duet) { const w = wrapFetch(W, 'fetch2'); if (w) { hookedFetch = w; rewraps++; } } } catch { } };
  setInterval(rewrapCheck, 1000);
  try {
    const IP = W.HTMLIFrameElement && W.HTMLIFrameElement.prototype, d = IP && Object.getOwnPropertyDescriptor(IP, 'contentWindow');
    if (d && d.get && !IP.__duet) {
      Object.defineProperty(IP, 'contentWindow', { configurable: true, enumerable: d.enumerable, get() { const win = d.get.call(this); try { if (win) wrapFetch(win, 'ifr'); } catch { } return win; } });
      IP.__duet = true;
    }
  } catch { }
  const resLog = [];  // { t, path, kind } from the browser's resource timing
  try {
    new W.PerformanceObserver(list => {
      for (const e of list.getEntries()) {
        const path = safePath(e.name); if (path === 'ext' || !/^api\./.test(path)) continue;
        resLog.push({ t: performance.timeOrigin + e.startTime, path, kind: word(e.initiatorType) || 'other', ms: Math.round(e.duration) });
        if (resLog.length > 400) resLog.splice(0, 100);
      }
    }).observe({ type: 'resource', buffered: true });
  } catch { }
  const workers = new Set();
  for (const name of ['Worker', 'SharedWorker']) {
    try {
      const C = W[name]; if (!C || C.__duet) continue;
      const P = new Proxy(C, { construct(T, args) { try { workers.add(safePath(String(args[0] || ''))); } catch { } return Reflect.construct(T, args); } });
      P.__duet = true; W[name] = P;
    } catch { }
  }
  try {
    const X = W.XMLHttpRequest && W.XMLHttpRequest.prototype;
    if (X && !X.__duet) {
      const open = X.open, send = X.send;
      X.open = function (m, url) { this.__duetM = m; this.__duetU = String(url || ''); return open.apply(this, arguments); };
      X.send = function () {
        try {
          const x = this; let seenLen = 0, isSse = false, noted = false, buf = '';
          x.addEventListener('readystatechange', () => {
            try {
              if (x.readyState >= 2 && !noted) {
                noted = true; const ct = ctKind(x.getResponseHeader('content-type')); note('xhr', x.__duetM, x.__duetU, ct);
                isSse = ct === 'sse' && safePath(x.__duetU) !== 'ext'; if (isSse) startStream();
              }
              if (isSse && x.readyState >= 3 && typeof x.responseText === 'string') {
                buf += x.responseText.slice(seenLen); seenLen = x.responseText.length;
                let i; while ((i = buf.indexOf('\n')) >= 0) { sseLine(buf.slice(0, i)); buf = buf.slice(i + 1); }
                if (x.readyState === 4) stream.done = true;
              }
            } catch { }
          });
        } catch { }
        return send.apply(this, arguments);
      };
      X.__duet = true;
    }
  } catch (e) { console.warn('[Duet] xhr hook off', e); }
  for (const [name, how] of [['EventSource', 'es'], ['WebSocket', 'ws']]) {
    try {
      const C = W[name]; if (!C || C.__duet) continue;
      const P = new Proxy(C, { construct(T, args) { try { note(how, 'GET', String(args[0] || ''), how); } catch { } return Reflect.construct(T, args); } });
      P.__duet = true; W[name] = P;
    } catch { }
  }
  // tags for one turn: requests seen since t0 that could carry a reply (not plain GETs of json), at most 4
  function netTags(t0) {
    const fetchNow = (() => { try { return W.fetch; } catch { return null; } })();
    const hook = hookState === 'ok' && fetchNow !== hookedFetch ? 'lost' : hookState;
    const seen = [], keys = new Set();
    const pri = e => e.ct === 'sse' ? 0 : e.how === 'ws' || e.how === 'es' ? 1 : e.m !== 'GET' ? 2 : 3;
    for (const e of netLog.filter(e => e.t >= t0 - 1500 && e.path !== 'ext' && pri(e) < 3).sort((a, b) => pri(a) - pri(b))) {
      const k = `${e.how}-${e.m}-${e.path}-${e.ct}`; if (keys.has(k)) continue; keys.add(k); seen.push(k); if (seen.length >= 4) break;
    }
    const t = [`hook=${hook}`, rewraps ? `rewrap=${rewraps}` : '', ...seen.map((k, i) => `net${i + 1}=${k}`)];
    // resource list: api requests that started in this turn, longest first (a streamed reply runs longest)
    const rk = new Set(), res = [];
    for (const e of resLog.filter(e => e.t >= t0 - 1500).sort((a, b) => b.ms - a.ms)) {
      const k = `${e.kind}-${e.path}`; if (rk.has(k)) continue; rk.add(k); res.push(`${k}-${Math.round(e.ms / 1000)}s`); if (res.length >= 4) break;
    }
    t.push(...res.map((k, i) => `res${i + 1}=${k}`));
    if (workers.size) t.push(`wk=${[...workers].slice(0, 3).join('.').slice(0, 80)}`);
    try { t.push(`sw=${W.navigator.serviceWorker && W.navigator.serviceWorker.controller ? 1 : 0}`); } catch { }
    if (stream.t0 >= t0 - 1500) t.push(`sse_ev=${stream.ev}`, `sse_tool=${stream.tools}`, stream.types.size ? `sse_types=${[...stream.types].join('.')}` : '', stream.blk.size ? `sse_blk=${[...stream.blk].join('.')}` : '');
    return t.filter(Boolean);
  }

  // v0.5.8: a cut turn (next send came before its row was written) used to read the NEXT turn's rpc counts (export
  // 15:34: light turn showed rpc_ids=1 with rpc_s after its own end). The state is now copied at the next send.
  let rpcPrev = null;
  const rpcSnap = () => ({ ...rpc, ids: new Set(rpc.ids), cts: new Set(rpc.cts), evs: new Set(rpc.evs), types: new Set(rpc.types), keys: new Set(rpc.keys) });
  function rpcTags(t0, statusAt, rpc = globalRpc()) {
    const t = [];
    if (rpc.n) t.push(`rpc=${rpc.n}`, `rpc_ct=${[...rpc.cts].join('.')}`, `rpc_kb=${Math.round(rpc.bytes / 1024)}`, `rpc_fr=${rpc.frames}`, rpc.f0 ? `rpc_f0=${rpc.f0}` : '', `rpc_ids=${rpc.ids.size}`, `rpc_kw=${rpc.kw}`, `rpc_ln=${rpc.lines}`, `rpc_js=${rpc.json}`, `rpc_st=${rpc.starts}`, rpc.shape ? `rpc_shape=${shapeTag(rpc.shape)}` : '', `rpc_b64=${rpc.b64}`, `rpc_bj=${rpc.bj}`, rpc.dshape ? `rpc_dshape=${shapeTag(rpc.dshape)}` : '', rpc.evs.size ? `rpc_ev=${[...rpc.evs].join('.')}` : '', rpc.types.size ? `rpc_types=${[...rpc.types].join('.')}` : '', rpc.keys.size ? `rpc_keys=${[...rpc.keys].join('.')}` : '', rpc.firstTool ? `rpc_s=${Math.round((rpc.firstTool - t0) / 1000)}` : '');
    if (statusAt) t.push(`status_s=${Math.round((statusAt - t0) / 1000)}`);
    return t.filter(Boolean);
  }
  const main = () => {
  const V = '0.8.0';
  const START_CTX_K = 38;          // fixed start of a chat (system prompt + tools), see the plan
  const IDLE_POLL_MS = 60_000;     // idle reading, to spot usage from other devices
  // v0.6.3: claude.ai's usage figure lags, so a turn's last +0.1–0.2 often lands after its 12 s after-reading. v0.6.2
  // took that late rise for usage from another device and flagged every turn in the next 15 min other_usage=1 (export
  // 12 Dec 16:00: every coin-mode row untrusted). Now an idle rise within LATE_MS of a turn's end is added to that turn
  // (cost, after, late_delta; tag late_idle=), and only rises later than that count as other usage, for OTHER_MS.
  const LATE_MS = 3 * 60_000;
  const OTHER_MS = 5 * 60_000;
  const AFTER_WAITS = [3_000, 12_000];
  // v0.7.0 ETA columns (silent: CSV and weekly CSV only). eta_s/lo/hi = ETA at send; eta_secs = send → last streaming
  // (NOT the logger's secs, which runs on to the end of the 3 s quiet wait); eta_first_s = send → first streaming;
  // eta_live* = ETA redone when the first tool call showed (eta_live_s = seconds into the reply); eta_stated_s = an ETA
  // Claude wrote in its reply; eta_ok = 1 only for clean timings; eta_flags = why not (cut, hidden, nostream, cap).
  const ETA_COLS = ['eta_mv', 'eta_kind', 'eta_s', 'eta_lo', 'eta_hi', 'eta_n', 'eta_first_s', 'eta_secs', 'eta_steps',
    'eta_live_s', 'eta_live', 'eta_live_lo', 'eta_live_hi', 'eta_stated_s', 'eta_in_range', 'eta_err_s', 'eta_ok', 'eta_flags'];
  const ETA_WCOLS = ['eta_turns', 'eta_ok_n', 'eta_secs', 'eta_in_n'];
  const COLS = ['id', 'v', 'date', 'time', 'chat', 'turn', 'model', 'ctx_k', 'pause_min', 'cold', 'before', 'after',
    'cost', 'late_delta', 'secs', 'steps_est', 'reply_chars', 'artifact', 'attachments', 'prompt_chars',
    'prompt_words', 'verbs', 'has_url', 'question', 'other_usage', 'reset', 'tags', 'w_before', 'w_after', 'w_cost',
    'est_pct', 'est_lo', 'est_hi', 'est_kind',  // v0.2.0: the estimate shown at send
    'tok_read_k', 'tok_new_k', 'tok_out_k', 'wtok_k',  // v0.4.0: the turn's tokens (see turnTokens)
    'live_kind', 'live_steps', 'live_pct', 'live_lo', 'live_hi', 'live_s',  // v0.5.0: the live estimate that was shown
    // v0.7.0: ETA (reply TIME), export only, never shown in the box. All eta_* columns come last and are kept apart
    // from the usage/coin columns above: own model (eta/eta-model.js), own flags (eta_flags, not tags), own trust (eta_ok).
    ...ETA_COLS];
  // v0.1.3: weekly usage is its own track. It moves in steps that take many turns, so a turn's
  // w_cost is usually 0; the weekly log gets one row per weekly tick with the 5h usage and turns behind it.
  const WCOLS = ['id', 'v', 'date', 'time', 'w_from', 'w_to', 'w_delta', 'five_used', 'turns', 'chats', 'mins',
    'five_per_w', 'other_usage', 'reset',
    ...ETA_WCOLS];  // v0.7.0: reply time behind this weekly tick (ETA, export only)
  const VERBS = {
    build: /\b(build|make|create|draw|design|generate|write)\b/i, film: /\b(animation|animate|film|video|motion)\b/i,
    artifact: /\b(artifact|page|site|dashboard|deck|slides|doc)\b/i, web: /\b(search|look up|latest|news|price|find out)\b/i,
    code: /\b(code|script|function|bug|fix|debug|refactor)\b/i, repo: /\b(repo|handoff|commit|push|branch|github)\b/i,
    resume: /\b(resume|continue|where we left|pick up)\b/i, explain: /\b(explain|why|how does|what is)\b/i,
    edit: /\b(edit|change|update|rename|tweak)\b/i, recall: /\b(show|pull up|recall|find)\b.*\b(my|the)\b/i,
  };

  // ---------- storage ----------
  const get = (k, d) => { try { return GM_getValue(k, d); } catch { return d; } };
  const set = (k, v) => { try { GM_setValue(k, v); } catch {} };
  const rows = () => get('rows', []);
  const texts = () => get('texts', {});
  const state = get('state', { lastSend: {}, turns: {}, idle: [] });
  const saveState = () => set('state', state);

  // ---------- usage endpoint ----------
  let org = get('org', null);
  async function getOrg() {
    if (org) return org;
    const r = await fetch('/api/organizations', { credentials: 'include' });
    const list = await r.json();
    const pick = list.find(o => (o.capabilities || []).includes('chat')) || list[0];
    org = pick && pick.uuid; set('org', org);
    return org;
  }
  async function reading() {
    try {
      const id = await getOrg();
      const r = await fetch(`/api/organizations/${id}/usage`, { credentials: 'include' });
      if (!r.ok) { if (r.status === 403 || r.status === 404) { org = null; set('org', null); } return null; }
      const u = await r.json(), f = u.five_hour || {}, w = u.seven_day || {};
      const pct = f.utilization_precise ?? f.utilization;
      if (pct == null) return null;  // field gone: stop cleanly (plan, risks)
      const wk = w.utilization_precise ?? w.utilization;
      const out = { pct: +pct, resets: f.resets_at || '', week: wk == null ? null : +wk, wresets: w.resets_at || '', t: Date.now() };
      observe(out);
      return out;
    } catch { return null; }
  }

  // ---------- weekly track (v0.1.3) ----------
  // Every reading (turn before/after, idle poll) goes through observe(). Between weekly ticks it adds
  // up the 5h usage spent (from ANY device: the 5h figure is account-wide) and the turns sent here.
  // State lives in GM storage, so several open tabs share one tally instead of counting twice.
  const jumpBy = (a, b, ms) => { const x = Date.parse(a), y = Date.parse(b); return isFinite(x) && isFinite(y) && Math.abs(y - x) > ms; };
  const wrows = () => get('wrows', []);
  let lastTick = null;
  function observe(r) {
    if (r.week == null) return;
    const wk = get('wk', null);
    if (!wk) { set('wk', { w: r.week, wresets: r.wresets, last5: r.pct, resets5: r.resets, five: 0, turns: 0, chats: [], since: r.t, other: 0 }); return; }
    // 5h spent since the last reading: a 5h reset counts the new window's usage from 0
    const fell = r.pct < wk.last5 - 0.05 || jumpBy(wk.resets5, r.resets, 30 * 60000);
    const add = fell ? r.pct : Math.max(0, r.pct - wk.last5);
    wk.five += add;
    // v0.2.2: one long span (since install or the last weekly reset) for the 5h→weekly rate. Single ticks are
    // 0.1-step noise (ratios 1–12); over a span of several weekly points the rounding error shrinks to a few %.
    const sp = get('wspan', null) || { w0: wk.w, five: 0 };
    sp.five += add; set('wspan', sp);
    wk.last5 = r.pct; wk.resets5 = r.resets;
    if (Math.abs(r.week - wk.w) >= 0.01) {
      const wreset = r.week < wk.w - 0.05 || jumpBy(wk.wresets, r.wresets, 24 * 3600000) ? 1 : 0;
      if (wreset) set('wspan', { w0: r.week, five: 0 });
      const d = new Date(r.t), delta = +(r.week - wk.w).toFixed(2);
      const row = {
        id: d.toISOString().slice(0, 19).replace(/[-:T]/g, ''), v: V, date: d.toISOString().slice(0, 10), time: d.toTimeString().slice(0, 5),
        w_from: wk.w, w_to: r.week, w_delta: wreset ? '' : delta, five_used: +wk.five.toFixed(2), turns: wk.turns,
        chats: wk.chats.length, mins: Math.round((r.t - wk.since) / 60000),
        five_per_w: !wreset && delta > 0 ? +(wk.five / delta).toFixed(2) : '', other_usage: wk.other ? 1 : 0, reset: wreset,
        eta_turns: wk.eta_turns || 0, eta_ok_n: wk.eta_ok_n || 0, eta_secs: +(wk.eta_secs || 0).toFixed(1), eta_in_n: wk.eta_in_n || 0,
      };
      const all = wrows();
      if (!all.some(x => x.w_from === row.w_from && x.w_to === row.w_to)) { all.push(row); set('wrows', all); }  // two tabs, one tick
      lastTick = row;
      Object.assign(wk, { w: r.week, wresets: r.wresets, five: 0, turns: 0, chats: [], since: r.t, other: 0, eta_turns: 0, eta_ok_n: 0, eta_secs: 0, eta_in_n: 0 });
    }
    set('wk', wk);
  }
  function weeklyTurn(chat) {  // count a sent turn toward the running weekly tally
    const wk = get('wk', null); if (!wk) return;
    wk.turns++; if (!wk.chats.includes(chat)) wk.chats.push(chat); set('wk', wk);
  }
  function weeklyEta(row) {  // v0.7.0: reply time behind the running weekly tally (ETA, export only)
    const wk = get('wk', null); if (!wk) return;
    wk.eta_turns = (wk.eta_turns || 0) + 1;
    if (+row.eta_ok === 1) { wk.eta_ok_n = (wk.eta_ok_n || 0) + 1; wk.eta_secs = (wk.eta_secs || 0) + +row.eta_secs; wk.eta_in_n = (wk.eta_in_n || 0) + (+row.eta_in_range === 1 ? 1 : 0); }
    set('wk', wk);
  }
  function weeklyOther() { const wk = get('wk', null); if (wk) { wk.other = 1; set('wk', wk); } }

  // ---------- page reading ----------
  const chatId = () => (location.pathname.match(/\/chat\/([\w-]+)/) || [])[1] || 'new';
  const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(36).slice(0, 6); };
  // v0.1.5: the page can hold several text boxes (hidden ones too), so take the one being typed in,
  // else the visible one nearest a Send button, else the largest visible one.
  const EDIT = 'div.ProseMirror[contenteditable="true"], [contenteditable="true"][role="textbox"], [contenteditable="true"], textarea';
  const shown = el => !!(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  const composer = (hint) => {
    const a = (hint && hint.closest && hint.closest(EDIT)) || (document.activeElement && document.activeElement.closest && document.activeElement.closest(EDIT));
    if (a) return a;
    const all = [...document.querySelectorAll(EDIT)].filter(shown);
    const send = document.querySelector('button[aria-label*="Send" i]');
    const near = send && all.find(el => { const f = send.closest('fieldset, form'); return f && f.contains(el); });
    if (near) return near;
    return all.sort((x, y) => y.clientWidth * y.clientHeight - x.clientWidth * x.clientHeight)[0] || null;
  };
  const streaming = () => !!document.querySelector('button[aria-label*="Stop" i], [data-is-streaming="true"]');
  const chatChars = () => (document.querySelector('main') || document.body).innerText.length;
  const model = () => {
    const b = document.querySelector('[data-testid="model-selector-dropdown"], button[aria-label*="model" i]');
    return b ? b.innerText.trim().replace(/[^\w. -]/g, '').slice(0, 30) : '';
  };
  const attachments = (box = composer()) => {
    if (!box) return 0;
    const form = box.closest('fieldset, form') || box.parentElement?.parentElement?.parentElement;
    return form ? form.querySelectorAll('[data-testid*="file" i], [data-testid*="attachment" i], img[alt]').length : 0;
  };
  const replies = () => document.querySelectorAll('[data-is-streaming], .font-claude-message, [data-testid="assistant-message"]');
  // at = index of this turn's reply (replies before the send = n0); -1 = newest
  function lastReply(at = -1) { const all = replies(); return (at < 0 ? all[all.length - 1] : all[at]) || null; }
  const TOOL_LINE = /^(used|ran|read|searched|fetched|created|edited|wrote|viewed|loaded|called|navigat|clicked|took|opened|published|copied|listed)\b/i;
  const TOOL_EL = '[data-testid*="tool" i]:not([data-testid*="tooltip" i])';
  // v0.5.3: for the live estimate, only tool-row elements and buttons whose label reads like a tool step count; the
  // plain-text line match (kept for steps_est) called a light 0.1% turn a tool turn at 2 s (export 14:45, 5p1s8a t5).
  // (v0.5.5 counted a turnstatus element as a tool; v0.5.6 dropped it: export 15:23 showed it on a light turn too)
  function pageTools(at) {
    const el = lastReply(at); if (!el) return 1;
    const els = el.querySelectorAll(TOOL_EL).length;
    const btn = [...el.querySelectorAll('button, summary, [role="button"]')].filter(b => { const t = (b.innerText || '').trim().split('\n')[0]; return t.length < 120 && TOOL_LINE.test(t); }).length;
    return Math.max(els, btn) + 1;
  }
  // v0.5.4: which data-testid names this turn's reply holds (fixed UI words, no text), so the next export shows how
  // claude.ai marks tool rows: the stricter v0.5.3 page check missed a web search turn (export 14:57, egjytx t6).
  function domTag(at) {
    const el = lastReply(at); if (!el) return '';
    const ids = new Set(); for (const x of el.querySelectorAll('[data-testid]')) { const w = word(x.getAttribute('data-testid').replace(/-/g, '_')); if (w) ids.add(w); if (ids.size >= 8) break; }
    return ids.size ? `dom=${[...ids].join('.').slice(0, 120)}` : 'dom=none';
  }
  const replyStats = () => replyStatsAt(-1);
  function replyStatsAt(at) {
    const el = lastReply(at); if (!el) return { chars: 0, steps: '', artifact: 0 };
    const lines = el.innerText.split('\n').map(s => s.trim()).filter(Boolean);
    const toolLines = lines.filter(l => l.length < 120 && TOOL_LINE.test(l)).length;
    const toolEls = el.querySelectorAll(TOOL_EL).length;  // v0.5.3: tooltips no longer count as tool rows
    const artifact = el.querySelector('a[href*="/artifact/"], iframe, [data-testid*="artifact" i]') ? 1 : 0;
    return { chars: el.innerText.length, steps: Math.max(toolLines, toolEls) + 1, artifact };
  }
  const features = text => ({
    prompt_chars: text.length,
    prompt_words: text.split(/\s+/).filter(Boolean).length,
    verbs: Object.keys(VERBS).filter(k => VERBS[k].test(text)).join(' '),
    has_url: /https?:\/\//.test(text) ? 1 : 0,
    question: /\?\s*$/.test(text.trim()) ? 1 : 0,
  });

  // ---------- conversation data (v0.1.2): real context size and tool steps ----------
  // The page hides tool outputs, so page text badly undercounts context (v0.1.0/0.1.1 read a flat 38k)
  // and tool rows aren't plain text lines (steps_est read 1). claude.ai's own conversation data has both.
  // v0.1.4: a turn cut short by a quick next send finds its own reply in the data: its prompt is the newest
  // human message, or the one before it once the next prompt (nextText) has landed. A reply still
  // streaming gives the steps so far (tag part=1).
  // v0.5.2: the live estimate in v0.5.0 read the conversation data, which claude.ai only fills in once the reply has
  // ended (export 12 Dec 14:28: the first tool call was seen at 60 of 63 s, 33/33, 65/67, 92/96, 15/15). Now the
  // reply's own stream is read as it arrives: the page's fetch is wrapped and a copy (clone) of each completion
  // response is read for content_block_start events of tool_use / server_tool_use type. The page reads the original
  // untouched. If claude.ai changes the stream, the page's tool rows (replyStatsAt) and the data are the backups.
  // v0.5.3: the stream hook now lives at the top of the script (document-start), see netHook.
  async function convPath() {
    const id = chatId(); if (id === 'new') return null;
    const o = await getOrg();
    const r = await fetch(`/api/organizations/${o}/chat_conversations/${id}?tree=True&rendering_mode=messages&render_all_tools=true`, { credentials: 'include' });
    if (!r.ok) return null;
    const j = await r.json(), msgs = j.chat_messages || [];
    let path = msgs;
    const by = new Map(msgs.map(m => [m.uuid, m]));
    if (j.current_leaf_message_uuid && by.has(j.current_leaf_message_uuid)) {
      path = []; let m = by.get(j.current_leaf_message_uuid), guard = 0;
      while (m && guard++ < 5000) { path.unshift(m); m = by.get(m.parent_message_uuid); }
    }
    return path;
  }
  // v0.4.0: tokens per turn (Maude's review, fix 1: measure tokens, not percent). Each tool call ends one model call
  // and starts the next, which re-reads the whole chat so far. Per turn, in thousands of tokens (chars ÷ 4):
  //   tok_read_k = context re-read, summed over the reply's calls (the 38k start + earlier turns + this turn so far)
  //   tok_new_k  = new input: the prompt, then each batch of tool results
  //   tok_out_k  = what Claude wrote: text, thinking and tool calls
  //   wtok_k     = 0.1 × read + new + 5 × out, the token-priced size of the turn (cached reads cheap, output dear)
  // logger/tokens.js turns wtok_k into % with a rate fitted over many turns, so every row gets a cost finer
  // than the 0.1 reading step. The three parts are kept so the weights can be refitted later.
  const blockChars = b => !b ? 0 : b.type === 'text' ? (b.text || '').length : b.type === 'thinking' ? (b.thinking || '').length
    : b.type === 'tool_use' ? (b.name || '').length + JSON.stringify(b.input ?? '').length : JSON.stringify(b.content ?? b).length;
  function turnTokens(priorChars, promptChars, reply) {
    const blocks = Array.isArray(reply.content) && reply.content.length ? reply.content : [{ type: 'text', text: reply.text || '' }];
    const calls = []; let cur = { in: promptChars, out: 0 }, prevResult = false;
    for (const b of blocks) {
      const isResult = b && b.type === 'tool_result';
      if (isResult && !prevResult) { calls.push(cur); cur = { in: 0, out: 0 }; }  // a new call starts after the tool results
      if (isResult) cur.in += blockChars(b); else cur.out += blockChars(b);
      prevResult = isResult;
    }
    calls.push(cur);
    let ctx = START_CTX_K * 4000 + priorChars, read = 0, fresh = 0, out = 0;
    for (const c of calls) { read += ctx; fresh += c.in; out += c.out; ctx += c.in + c.out; }
    const k = x => +(x / 4000).toFixed(1);
    return { read_k: k(read), new_k: k(fresh), out_k: k(out), wtok_k: k(0.1 * read + fresh + 5 * out), calls: calls.length };
  }
  const said = m => (Array.isArray(m.content) ? m.content.filter(b => b && b.type === 'text').map(b => b.text || '').join('') : (m.text || '')).trim();
  async function convStatsCut(ownText, nextText) {
    try {
      // v0.1.8: match the PAIR (this prompt, then the prompt that cut it) from the end. v0.1.7 matched the cutting
      // prompt alone, so when it hadn't landed in the data yet an OLDER identical prompt matched (a files-only send
      // has empty text, like every earlier files-only send) and the turn took a much older reply (1pi3tk turn 5).
      // Retry a few times while the cutting prompt lands; then fall back to the newest prompt equal to this one.
      const own = (ownText || '').trim(), nxt = nextText == null ? null : nextText.trim();
      let path = null, hs = [], pi = null;
      for (let tries = 0; tries < 4 && pi == null; tries++) {
        if (tries) await sleep(1500);
        path = await convPath(); if (!path || !path.length) return null;
        hs = path.map((m, i) => m.sender === 'human' ? i : -1).filter(i => i >= 0);
        if (!hs.length) return null;
        if (nxt == null) { pi = hs[hs.length - 1]; break; }
        for (let k = hs.length - 1; k > 0 && k >= hs.length - 4; k--)
          if (said(path[hs[k]]) === nxt && said(path[hs[k - 1]]) === own) { pi = hs[k - 1]; break; }
      }
      if (pi == null) for (let k = hs.length - 1; k >= 0; k--) if (said(path[hs[k]]) === own) { pi = hs[k]; break; }
      if (pi == null) return null;
      const reply = path.slice(pi + 1).find((m, k, a) => m.sender === 'assistant' && !a.slice(0, k).some(x => x.sender === 'human'));
      if (!reply) return null;
      const size = m => JSON.stringify(m.content ?? m.text ?? '').length + (m.attachments ? JSON.stringify(m.attachments).length : 0);
      const blocks = Array.isArray(reply.content) ? reply.content : [];
      const steps = blocks.filter(b => b && b.type === 'tool_use').length + 1;
      const text = blocks.filter(b => b && b.type === 'text').reduce((n, b) => n + (b.text || '').length, 0) || (reply.text || '').length;
      const priorChars = path.slice(0, pi).reduce((n, m) => n + size(m), 0);
      return { ctx: Math.round(START_CTX_K + priorChars / 4000), steps, chars: text, tok: turnTokens(priorChars, size(path[pi]), reply) };
    } catch { return null; }
  }
  async function convStats() {
    try {
      const id = chatId(); if (id === 'new') return null;
      const o = await getOrg();
      const r = await fetch(`/api/organizations/${o}/chat_conversations/${id}?tree=True&rendering_mode=messages&render_all_tools=true`, { credentials: 'include' });
      if (!r.ok) return null;
      const j = await r.json(), msgs = j.chat_messages || [];
      if (!msgs.length) return null;
      // follow the current branch (edits/retries make a tree)
      let path = msgs;
      const by = new Map(msgs.map(m => [m.uuid, m]));
      if (j.current_leaf_message_uuid && by.has(j.current_leaf_message_uuid)) {
        path = []; let m = by.get(j.current_leaf_message_uuid), guard = 0;
        while (m && guard++ < 5000) { path.unshift(m); m = by.get(m.parent_message_uuid); }
      }
      const size = m => JSON.stringify(m.content ?? m.text ?? '').length + (m.attachments ? JSON.stringify(m.attachments).length : 0);
      const last = path[path.length - 1];
      if (!last || last.sender !== 'assistant') return null;
      const blocks = Array.isArray(last.content) ? last.content : [];
      const steps = blocks.filter(b => b && b.type === 'tool_use').length + 1;
      const text = blocks.filter(b => b && b.type === 'text').reduce((n, b) => n + (b.text || '').length, 0) || (last.text || '').length;
      const priorChars = path.slice(0, -2).reduce((n, m) => n + size(m), 0);  // everything before this prompt
      const prompt = path.length >= 2 ? size(path[path.length - 2]) : 0;
      const stated = EtaModel.statedEta(blocks.filter(b => b && b.type === 'text').map(b => b.text || '').join('\n') || last.text || '');  // v0.7.0: seconds only, no text kept
      return { ctx: Math.round(START_CTX_K + priorChars / 4000), steps, chars: text, tok: turnTokens(priorChars, prompt, last), stated };
    } catch { return null; }
  }

  // ---------- estimate at send (v0.3.0): logger/usage-model.js, the same model as the site's predictor ----------
  // Each kind starts from its measured prior and moves toward this browser's own logged turns of that kind
  // (weight n/(n+4)); range = 20th–80th percentile, blended. Learns from every turn you log, no download needed.
  // MODEL-START (copied from logger/usage-model.js by node logger/sync.js; edit that file, not this block)
  const UsageModel = (function () {
    const module = { exports: {} };
    // Duet usage model: predicts what share of the 5-hour limit a claude.ai prompt will use, before it is sent.
    // Built like Duet-ETA's eta-model.js: one file for the page (browser), the logger userscript (copied in by
    // logger/sync.js) and node tools.
    // Method: each prompt gets a KIND from fixed keywords (the same groups the logger records; no prompt text kept).
    // The estimate for a kind starts from a prior (the calibration table measured 2026-12-11) and moves toward
    // the user's own logged turns of that kind as they pile up (weight n/(n+K)). The range is the 20th–80th
    // percentile of those turns, blended the same way, always covering the median of your own turns, and never
    // narrower than ±0.1 (readings move in 0.1 steps).
    (function (root, factory) {
      module.exports = factory();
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
    return module.exports;
  })();
  // MODEL-END

  // ---------- v0.7.0 ETA model: eta/eta-model.js (reply time), silent ----------
  // ETA-MODEL-START (copied from eta/eta-model.js by node logger/sync.js; edit that file, not this block)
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
    return module.exports;
  })();
  // ETA-MODEL-END
  // Own history for the ETA = this browser's v0.7.0+ rows with a clean timing (older rows' secs include the quiet wait).
  const etaRows = () => rows().filter(r => r.eta_secs !== '' && r.eta_secs != null)
    .map(r => ({ kind: r.eta_kind, secs: r.eta_secs, steps: r.eta_steps, ok: r.eta_ok, tags: r.eta_flags || '' }));
  function estimate(verbs, first, ctxK, words, chat) {  // v0.8.0: words + chat so a short go-ahead takes its plan's size
    const all = rows(), plan = first ? null : UsageModel.planOf(all.filter(r => r.chat === chat));
    const e = UsageModel.predict({ verbs, first, ctxK, words, plan }, all);
    return { kind: e.kind, pct: e.pct, lo: e.lo, hi: e.hi, n: e.n, plan: e.plan };
  }
  const TOL = 0.05;  // readings are rounded to 0.1, as in score.js
  let curEst = null, curLive = null;
  // v0.5.0: live estimate while the reply runs. Every 4 s the conversation data is read (a claude.ai fetch, no Claude
  // usage): tool calls so far (k) and tokens so far. No tool call yet = light turn; each call moves it up a band
  // (UsageModel.live). The row keeps the estimate that mattered: the first one that saw a tool call, else the last
  // light one, with live_s = seconds after send, so score.js can grade it like the estimate at send.
  async function liveStats(ownText) {
    try {
      const path = await convPath(); if (!path || path.length < 2) return null;
      const last = path[path.length - 1], prev = path[path.length - 2];
      if (last.sender !== 'assistant' || prev.sender !== 'human' || said(prev) !== (ownText || '').trim()) return null;
      const size = m => JSON.stringify(m.content ?? m.text ?? '').length + (m.attachments ? JSON.stringify(m.attachments).length : 0);
      const blocks = Array.isArray(last.content) ? last.content : [];
      const k = blocks.filter(b => b && b.type === 'tool_use').length + 1;
      const prior = path.slice(0, -2).reduce((n, m) => n + size(m), 0);
      return { k, wtok_k: turnTokens(prior, size(prev), last).wtok_k };
    } catch { return null; }
  }

  // ---------- one turn ----------
  // v0.1.1: a send during a turn no longer gets dropped. It cuts the running turn short
  // (that turn takes its after-reading now and is tagged cut=1), then logs as its own turn.
  let busy = false, lastAfter = null, cut = null, wasCut = false, nextText = null, nextBeforeP = null, cutAt = 0;
  const wait = ms => new Promise(res => { const t = setTimeout(res, Math.max(0, ms)); cut = () => { clearTimeout(t); wasCut = true; res(); }; });
  // v0.1.6: sends made while a turn is still being logged queue up IN ORDER (v0.1.5 let two waiting sends run at
  // once and overwrite each other). Each send takes its before-reading at the moment it is sent, and a turn that
  // already has a later send waiting is cut at once; nextText = the FIRST send that came after it.
  let chain = Promise.resolve();
  const queued = [];
  function onSend(text) {
    const t0 = Date.now(), attach = lastAttach;
    if (!text.trim() && !attach) return;  // v0.1.4: a send with files and no text is still a turn
    const beforeP = reading();
    if (busy) rpcPrev = rpcSnap();  // v0.5.8: keep the cut turn's own counts
    startRpc();  // v0.5.5: rpc tool counts belong to the newest send
    if (busy) { cutAt = t0; if (nextText == null) { nextText = text; nextBeforeP = beforeP; } wasCut = true; if (cut) cut(); }  // v0.7.2: cutAt for the ETA
    queued.push({ text, beforeP });
    chain = chain.then(() => runTurn(text, t0, attach, beforeP)).catch(e => { console.warn('[Duet] turn failed', e); busy = false; });
  }
  async function runTurn(text, t0, attach, beforeP) {
    queued.shift();
    busy = true; cut = null; wasCut = queued.length > 0; nextText = wasCut ? queued[0].text : null; nextBeforeP = wasCut ? queued[0].beforeP : null; paint(null, true);
    const n0 = replies().length;
    const chat = hash(chatId()), feats = features(text);
    const ctx = Math.round(START_CTX_K + chatChars() / 4000);
    const prev = state.lastSend[chat];
    const est = estimate(feats.verbs, chatId() === 'new' || !(state.turns[chat] > 0), ctx, feats.prompt_words, chat); curEst = est; paint(null, true);
    const etaP = EtaModel.predict(EtaModel.features(text, attach), etaRows());  // v0.7.0: silent, logged only
    let etaFirst = 0, etaLast = 0, etaHid = document.hidden ? 1 : 0, etaLive = null, etaCap = 0, etaDone = false;
    const pause = prev ? (t0 - prev) / 60000 : '';
    const before = await beforeP;
    const idleMoved = (state.idle || []).some(x => t0 - x < OTHER_MS);  // usage moved while nothing was sent (v0.6.3: 15 → 5 min)
    // wait for the reply: streaming starts, then ends and stays ended for 3 s
    let seen = false, quietSince = 0;
    const started = Date.now();
    let livePoll = 0, liveBusy = false, kept = null, liveSrc = ''; curLive = null;
    // v0.5.2: tool calls so far = the most of three sources: the reply stream (live), the page's tool rows, and the
    // conversation data (only fills in at the end). Polled every 2 s (data fetch every 4 s). Tag livesrc= says which
    // source first showed the tool call, so the next export tells whether the stream hook works on the real site.
    let dataPoll = 0, lastData = null, prevKD = 1, statusAt = 0;
    const liveTick = () => {
      if (liveBusy || Date.now() - livePoll < 2000 || Date.now() - started < 1500) return;
      livePoll = Date.now(); liveBusy = true;
      const wantData = Date.now() - dataPoll >= 4000; if (wantData) dataPoll = Date.now();
      (wantData ? liveStats(text) : Promise.resolve(lastData)).then(ls => {
        if (wantData && ls) lastData = ls;
        if (!busy) return;
        const kS = Math.max(stream.t0 >= t0 - 1000 ? stream.tools + 1 : 1, rpcTools() + 1);
        const kDnow = replies().length > n0 ? pageTools(n0) : 1, kD = Math.min(kDnow, prevKD); prevKD = kDnow;  // v0.5.3: page must agree twice
        const kA = ls ? ls.k : 1, k = Math.max(kS, kD, kA);
        if (!ls && k === 1 && !(stream.t0 >= t0 - 1000) && !rpc.n) return;  // nothing to go on yet
        const tr = tokRate(), L = UsageModel.live(k, rows(), tr && ls ? ls.wtok_k * tr.r : null);
        L.s = Math.round((Date.now() - t0) / 1000); curLive = L;
        if (k > 1 && !etaLive) { const el = (Date.now() - t0) / 1000; etaLive = { ...EtaModel.live(k, etaRows(), el), s: Math.round(el) }; }  // v0.7.0
        if (!kept || kept.kind === 'light') {  // first tool-turn estimate wins; light ones keep updating
          kept = L;
          liveSrc = k === 1 ? '' : k === kS ? (rpcTools() + 1 >= k && rpcTools() ? 'rpc' : 'stream') : k === kD ? (statusAt ? 'status' : 'page') : 'data';
        }
        paint(null, true);
      }).finally(() => { liveBusy = false; });
    };
    if (!wasCut) await new Promise(res => {
      const iv = setInterval(() => {
        liveTick();
        const s = streaming();
        if (s) { seen = true; quietSince = 0; const nw = Date.now(); etaFirst ||= nw; etaLast = nw; }
        if (document.hidden) etaHid = 1;  // v0.7.0: hidden tabs throttle timers, so the timing isn't clean
        else if (seen || Date.now() - started > 20_000) { quietSince ||= Date.now(); if (Date.now() - quietSince > 3_000) { etaDone = seen; clearInterval(iv); res(); } }
        if (Date.now() - started > 30 * 60_000) { etaCap = 1; clearInterval(iv); res(); }  // 30-min cap
      }, 500);
      cut = () => { wasCut = true; clearInterval(iv); res(); };
    });
    const secs = Math.round((Date.now() - t0) / 1000);
    const reads = [];
    for (const w of AFTER_WAITS) {
      if (!wasCut) await wait(w - (reads.length ? AFTER_WAITS[reads.length - 1] : 0));
      reads.push(wasCut && nextBeforeP ? (await nextBeforeP) : await reading());  // v0.1.7: cut turn ends at the next send's before-reading, so costs don't overlap
      if (wasCut) break;  // cut short: one reading now, before the next prompt's cost lands
    }
    const after = reads[reads.length - 1], early = reads[0];
    const rs = wasCut ? replyStatsAt(n0) : replyStats();
    // v0.1.4: a cut turn reads its own reply by position (h0) after a short pause, instead of falling back to the page
    const cs = wasCut ? (await sleep(1500), await convStatsCut(text, nextText)) : await convStats();
    const src = cs ? 'api' : 'dom';
    if (chatId() !== 'new') { /* a new chat gets its id once sent */ }
    const chatNow = hash(chatId());
    state.turns[chatNow] = (state.turns[chatNow] || 0) + 1;
    state.lastSend[chatNow] = t0; saveState();
    weeklyTurn(chatNow);
    // v0.1.2: resets_at shifts a little between calls, so v0.1.0/0.1.1 flagged every turn as a reset.
    // A real reset = usage fell, or the reset time jumped by more than 30 minutes.
    const jump = (a, b) => { const x = Date.parse(a), y = Date.parse(b); return isFinite(x) && isFinite(y) && Math.abs(y - x) > 30 * 60000; };
    const reset = before && after && (after.pct < before.pct - 0.05 || jump(before.resets, after.resets)) ? 1 : 0;
    const d = new Date(t0);
    // v0.7.0 ETA (silent). Lessons from usage: measure the real end (last streaming, not the quiet wait), flag every
    // timing that isn't clean instead of deleting it, keep its own model version per row, no text, own trust flag.
    function etaFields() {
      const r1 = x => Math.round(x * 10) / 10;
      // v0.7.2: a send that lands after the reply finished streaming (during the after-readings) doesn't cut the TIMING
      // (export 12 Dec 16:26: a finished 'capital' reply was flagged cut=1 with 25 s instead of ~1 s).
      const etaCut = wasCut && !etaDone && !(etaLast && cutAt - etaLast > 1000);  // stream already off 1+ s at the next send = not cut
      const secs = etaFirst ? r1(Math.max(0.1, ((etaCut ? Date.now() : etaLast) - t0) / 1000)) : '';
      const flags = [etaCut ? 'cut=1' : '', etaHid ? 'hidden=1' : '', etaFirst ? '' : 'nostream=1', etaCap ? 'cap=1' : ''].filter(Boolean);
      const ok = secs !== '' && !flags.length ? 1 : 0;
      const stated = cs && cs.stated !== '' ? cs.stated : (() => { const el = replies()[n0]; return el ? EtaModel.statedEta(el.innerText || '') : ''; })();
      return {
        eta_mv: EtaModel.MODEL_V, eta_kind: etaP.kind, eta_s: etaP.eta, eta_lo: etaP.lo, eta_hi: etaP.hi, eta_n: etaP.n,
        eta_first_s: etaFirst ? r1((etaFirst - t0) / 1000) : '', eta_secs: secs, eta_steps: cs ? cs.steps : rs.steps,
        eta_live_s: etaLive ? etaLive.s : '', eta_live: etaLive ? etaLive.eta : '', eta_live_lo: etaLive ? etaLive.lo : '', eta_live_hi: etaLive ? etaLive.hi : '',
        eta_stated_s: stated, eta_in_range: ok ? (secs >= etaP.lo && secs <= etaP.hi ? 1 : 0) : '', eta_err_s: ok ? r1(secs - etaP.eta) : '',
        eta_ok: ok, eta_flags: flags.join(';'),
      };
    }
    const row = {
      id: `${d.toISOString().slice(0, 19).replace(/[-:T]/g, '')}-${chatNow}`, v: V,
      date: d.toISOString().slice(0, 10), time: d.toTimeString().slice(0, 5),
      chat: chatNow, turn: state.turns[chatNow], model: model(), ctx_k: cs ? cs.ctx : ctx,
      pause_min: pause === '' ? '' : pause.toFixed(1), cold: pause === '' || pause > 5 ? 1 : 0,
      before: before ? before.pct : '', after: after ? after.pct : '',
      cost: before && after && !reset ? +(after.pct - before.pct).toFixed(2) : '',
      late_delta: early && after ? +(after.pct - early.pct).toFixed(2) : '',
      secs, steps_est: cs ? cs.steps : rs.steps, reply_chars: cs ? cs.chars : rs.chars, artifact: rs.artifact, attachments: attach,
      ...feats, other_usage: idleMoved ? 1 : 0, reset,
      tags: [get('tags', ''), wasCut ? 'cut=1' : '', wasCut && cs ? 'part=1' : '', !text.trim() ? 'files_only=1' : '', `src=${src}`, liveSrc ? `livesrc=${liveSrc}` : '', ...netTags(t0), ...(wasCut && rpcPrev ? rpcTags(t0, 0, rpcPrev) : rpcTags(t0, 0)), domTag(wasCut ? n0 : -1)].filter(Boolean).join(';'),
      w_before: before && before.week != null ? before.week : '', w_after: after && after.week != null ? after.week : '',
      w_cost: before && after && before.week != null && after.week != null && after.week >= before.week - 0.05
        ? +(after.week - before.week).toFixed(2) : '',
      est_pct: est.pct, est_lo: est.lo, est_hi: est.hi, est_kind: est.kind,
      live_kind: kept ? kept.kind : '', live_steps: kept ? kept.steps : '', live_pct: kept ? kept.pct : '',
      live_lo: kept ? kept.lo : '', live_hi: kept ? kept.hi : '', live_s: kept ? kept.s : '',
      tok_read_k: cs ? cs.tok.read_k : '', tok_new_k: cs ? cs.tok.new_k : '', tok_out_k: cs ? cs.tok.out_k : '', wtok_k: cs ? cs.tok.wtok_k : '',
      ...etaFields(),
    };
    const all = rows(); all.push(row); set('rows', all);
    weeklyEta(row);
    const tx = texts(); tx[row.id] = text; set('texts', tx);
    set('lastTurn', { id: row.id, t: Date.now() });  // v0.6.3: a late rise in the next LATE_MS belongs to this row
    lastAfter = after; cut = null; busy = false; curEst = null; curLive = null; paint(row);
  }
  const sleep = ms => new Promise(r => setTimeout(r, Math.max(0, ms)));

  // ---------- send detection (capture phase, before the box is cleared) ----------
  let lastAttach = 0;
  const grab = (hint) => { const b = composer(hint); lastAttach = attachments(b); return b ? (b.value ?? b.innerText ?? '') : ''; };
  // v0.1.5: one line per send in the console ([Duet] …) so a missed send can be diagnosed without code
  const sent = (how, text) => { console.info(`[Duet ${V}] send via ${how}: ${text.trim().length} chars, ${lastAttach} file(s)${!text.trim() && !lastAttach ? ' (empty, skipped)' : ''}`); onSend(text); };
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    if (!e.target.closest || !e.target.closest(EDIT)) return;
    sent('enter', grab(e.target));
  }, true);
  document.addEventListener('click', e => {
    const btn = e.target.closest('button[aria-label*="Send" i]');
    if (btn && !btn.disabled) sent('button', grab());
  }, true);
  console.info(`[Duet ${V}] loaded`);

  // ---------- idle reading: usage that moves while nothing is sent = other devices ----------
  // v0.6.3: a rise soon after a turn ended is that turn's late cost (the usage figure lags), not another device.
  // Returns true if the rise was added to the last turn's row. A reset (fall) never comes here (rise only).
  function foldLate(r, rise) {
    const lt = get('lastTurn', null);
    if (!lt || r.t - lt.t > LATE_MS) return false;
    const all = rows(), row = all.find(x => x.id === lt.id);
    if (!row || +row.reset === 1) return false;
    const add = +rise.toFixed(2), num = v => (v === '' || v == null ? null : +v);
    if (num(row.cost) != null) row.cost = +(num(row.cost) + add).toFixed(2);
    if (num(row.late_delta) != null) row.late_delta = +(num(row.late_delta) + add).toFixed(2);
    row.after = r.pct;
    const prev = (String(row.tags || '').match(/\blate_idle=([\d.]+)/) || [])[1];
    const tag = `late_idle=${+((prev ? +prev : 0) + add).toFixed(2)}`;
    row.tags = prev ? row.tags.replace(/\blate_idle=[\d.]+/, tag) : [row.tags, tag].filter(Boolean).join(';');
    set('rows', all);
    if (lastRow && lastRow.id === row.id) paint(row);
    return true;
  }
  setInterval(async () => {
    if (busy || document.hidden) return;
    const r = await reading(); if (!r) return;
    if (lastAfter && r.pct - lastAfter.pct >= 0.1) {
      if (!foldLate(r, r.pct - lastAfter.pct)) {
        state.idle.push(Date.now()); state.idle = state.idle.slice(-20); saveState();
        weeklyOther();
      }
    }
    lastAfter = r;
    if (!busy) paint();  // v0.7.3: keep the 5-hour bar current
  }, IDLE_POLL_MS);

  // ---------- panel ----------
  const csvCell = v => String(v ?? '').replace(/[,\n\r"]/g, ' ');
  const toCsv = (list, cols = COLS) => [cols.join(','), ...list.map(r => cols.map(c => csvCell(r[c])).join(','))].join('\n') + '\n';
  function download(name, body, type) {
    const url = URL.createObjectURL(new Blob([body], { type }));
    try { GM_download({ url, name }); } catch { const a = Object.assign(document.createElement('a'), { href: url, download: name }); a.click(); }
  }
  let panel;
  let lastRow = null;
  const fmtP = x => `${(+x).toFixed(1)}%`;
  // v0.2.2: a turn's weekly cost = its 5h cost ÷ (5h points per 1 weekly point). The rate comes from the long span
  // in this browser once weekly has moved 1+ point (5h used ÷ weekly rise); before that, Duet's measured 6.1
  // (2026-12-12: 5h +30.1 vs weekly +4.9 over 1h40m, 6.0–6.3 with the 0.1 rounding).
  const W_RATE_DEFAULT = 6.1;
  // v0.6.0 (display only, no change to what is measured): costs also shown in Claude Coins. 1 coin = mean 5-hour cost of
  // one coin-v1 action (coin/runs.csv, 2026-12-12: 0.593%). Update with coin/estimate.js --table after Monday runs.
  const COIN_PCT = 0.593;
  const fmtC = p => { const c = +p / COIN_PCT; return (c >= 9.95 ? c.toFixed(0) : c.toFixed(1)) + ' coin' + (Math.abs(c - 1) < 0.05 ? '' : 's'); };
  // v0.6.1: the coin amount is the headline: large and gold (Joey, 2026-12-12 15:57).
  const goldC = p => `<span style="font-size:15px;line-height:1.1;color:#ffc83d;font-weight:700">${fmtC(p)}</span>`;
  function wRate() {
    const sp = get('wspan', null), wk = get('wk', null);
    if (sp && wk && wk.w - sp.w0 >= 1 && sp.five > 0) return { r: sp.five / (wk.w - sp.w0), own: true, lo: sp.five / (wk.w - sp.w0 + 0.1), hi: sp.five / (wk.w - sp.w0 - 0.1) };
    return { r: W_RATE_DEFAULT, own: false };
  }
  // v0.4.0: token-priced cost = wtok_k × (% per 1k weighted tokens). The rate is pooled over this browser's own clean
  // rows (Σ cost ÷ Σ wtok_k) once they add up to 2+ points, so the 0.1 rounding is under ~±5% of it; until then no rate.
  function tokRate() {
    const use = rows().filter(r => r.wtok_k !== '' && r.wtok_k != null && r.cost !== '' && +r.reset === 0 && +r.other_usage === 0 && !/part=1/.test(r.tags || ''));
    const c = use.reduce((a, r) => a + +r.cost, 0), t = use.reduce((a, r) => a + +r.wtok_k, 0);
    return c >= 2 && t > 0 ? { r: c / t, n: use.length, c } : null;
  }
  const fmtW = x => x >= 0.095 ? x.toFixed(1) : x >= 0.0095 ? x.toFixed(2) : x > 0 ? '<0.01' : '0';
  // v0.3.1: import reminder. Imports are the only step that uses Claude usage, so the box asks for one only
  // when it is worth it: 25+ turns since the last CSV export, or 5+ turns and a day since. 'later' snoozes 6 h.
  // v0.6.0: exports less often to cut the overhead of importing them (Joey, 2026-12-12): 50+ turns, or 10+ and 2 days.
  const IMPORT_TURNS = 50, IMPORT_MIN = 10, IMPORT_DAY_MS = 2 * 24 * 3600_000, SNOOZE_MS = 6 * 3600_000;
  function importInfo() {
    const n = rows().length;
    let ex = get('exported', null);
    if (!ex || ex.n > n) { ex = { n, at: Date.now(), snooze: 0 }; set('exported', ex); }  // first run, or after clear
    const fresh = n - ex.n, age = Date.now() - ex.at;
    const due = (fresh >= IMPORT_TURNS || (fresh >= IMPORT_MIN && age >= IMPORT_DAY_MS)) && Date.now() > (ex.snooze || 0);
    return { fresh, due };
  }
  function paint(last, logging) {
    if (last) lastRow = last; else last = lastRow;
    if (!panel) {
      panel = document.createElement('div');
      // v0.2.0: same look as the ETA box (colours, font, size)
      panel.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:99999;font:10px/1.3 system-ui;background:#101820;color:#e9eff8;border:1px solid #1a2433;border-radius:6px;padding:3px 6px;opacity:.9;max-width:260px';
      document.body.appendChild(panel);
    }
    const n = rows().length, wk = get('wk', null);
    const w = wk ? ` <span style="opacity:.6">· W ${wk.w}%</span>` : '';
    let line = '';
    if ((logging || busy) && curEst) {
      line = `<div>est <b>${fmtC(curEst.pct)}</b> <span style="opacity:.6">(${fmtP(curEst.pct)}, ${fmtP(curEst.lo)}–${fmtP(curEst.hi)}, ${(UsageModel.NAMES[curEst.kind] || curEst.kind).toLowerCase()}${curEst.n ? ', learned from ' + curEst.n + ' of yours' : ''})</span> · <span style="color:#5ef0ff">logging…</span></div>`;
      if (curLive) line += `<div>live <b>${fmtC(curLive.pct)}</b> <span style="opacity:.6">(${fmtP(curLive.pct)}, ${fmtP(curLive.lo)}–${fmtP(curLive.hi)}, ${curLive.kind === 'tool' ? `tool turn · ${curLive.steps - 1} tool call${curLive.steps > 2 ? 's' : ''}` : 'light so far'}${curLive.n ? ', from ' + curLive.n + ' of yours' : ''})</span></div>`;
    } else if (last) {
      const has = last.cost !== '' && last.est_pct !== '' && last.est_pct != null;
      const inr = has && +last.cost >= +last.est_lo - TOL && +last.cost <= +last.est_hi + TOL;
      const tag = !has ? '' : /cut=1/.test(last.tags) ? '<span style="opacity:.6">cut</span>' : inr ? '<span style="color:#5dffb0">in range</span>' : '<span style="color:#ff6b5e">out of range</span>';
      const a = last.cost === '' ? (last.reset ? 'reset' : '?') : `${fmtC(last.cost)}</b> <span style="opacity:.6">(${fmtP(last.cost)})</span><b>`;
      const wc = last.cost !== '' && +last.cost >= 0 ? ` <span style="opacity:.6" title="${(() => { const w = wRate(); return w.own ? `rate ${w.r.toFixed(2)} (${w.lo.toFixed(2)}–${w.hi.toFixed(2)}) 5h pts per weekly pt, measured here` : 'rate 6.1 5h pts per weekly pt (Duet default until weekly rises 1 pt here)'; })()}">· ≈W +${fmtW(+last.cost / wRate().r)}%</span>` : '';
      const tr = last.wtok_k !== '' && last.wtok_k != null ? tokRate() : null;
      const tk = last.wtok_k === '' || last.wtok_k == null ? '' : tr
        ? ` <span style="opacity:.6" title="token-priced: ${last.wtok_k}k weighted tokens × ${(tr.r * 1000).toFixed(2)}% per 1M (pooled over ${tr.n} of your turns, ${tr.c.toFixed(1)} pts)">· tok ${(+last.wtok_k * tr.r).toFixed(2)}%</span>`
        : ` <span style="opacity:.6" title="weighted tokens; a % appears once your clean turns add up to 2 points">· ${last.wtok_k}k tok</span>`;
      line = `<div>last: <b>${a}</b>${tk}${last.est_pct !== '' && last.est_pct != null ? ` vs est ${fmtC(last.est_pct)}` : ''} ${tag}${wc}</div>`;
    }
    // v0.6.2: the coin headline sits at the very top of the box (Joey, 2026-12-12 15:58): live while the reply runs,
    // else the estimate at send, else the last turn's real cost.
    const busyNow = (logging || busy) && curEst;
    const top = busyNow ? (curLive ? `${goldC(curLive.pct)} <span style="opacity:.6">live</span>` : `${goldC(curEst.pct)} <span style="opacity:.6">est</span>`)
      : last && last.cost !== '' ? `${goldC(last.cost)} <span style="opacity:.6">last turn</span>` : '';
    // v0.7.3 (display only): a gold bar to the right of the headline = 5-hour usage now, like claude.ai's own usage bar
    // (Joey, 2026-12-12 16:30). Latest reading: idle poll or the last turn's after-reading.
    const five = lastAfter && lastAfter.pct != null ? +lastAfter.pct : last && last.after !== '' && last.after != null ? +last.after : null;
    const bar = five == null ? '' : (() => { const f = Math.max(0, Math.min(100, five)); const col = f >= 90 ? '#ff6b5e' : '#ffc83d';
      return ` <span title="5-hour usage ${f.toFixed(1)}%" style="display:inline-flex;align-items:center;gap:3px;vertical-align:middle;margin-left:6px"><span style="display:inline-block;width:64px;height:7px;border-radius:4px;background:#2a3445;overflow:hidden"><span style="display:block;height:100%;width:${f}%;background:${col};border-radius:4px"></span></span><span style="color:${col};font-weight:600">${Math.round(f)}%</span></span>`; })();
    const im = importInfo();
    const rem = im.due ? `<div style="color:#ffb547;margin-top:2px">Import due: ${im.fresh} new turns. Click <b>CSV</b> + <b>weekly CSV</b>, then in a fresh chat say "import my Duet export". <button data-a="later">later</button></div>` : '';
    panel.innerHTML = `${top || bar ? `<div style="margin-bottom:1px">${top}${bar}</div>` : ''}<b>Usage</b> <span style="opacity:.5">v${V}</span> <span style="opacity:.6">· ${n} rows · ${im.fresh} since export</span>${w}${line}${rem}
      <div style="margin-top:2px;display:flex;gap:3px;flex-wrap:nowrap">
      <button data-a="csv">CSV</button><button data-a="wcsv">weekly CSV</button><button data-a="text">texts (local)</button><button data-a="tags">tags</button><button data-a="clear">clear</button></div>`;
    panel.querySelectorAll('button').forEach(b => { b.style.cssText = 'font:9px system-ui;padding:0 4px;border-radius:4px;border:0;cursor:pointer'; });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b || !panel || !panel.contains(b)) return;
    const stamp = new Date().toISOString().slice(0, 10);
    if (b.dataset.a === 'csv') { download(`duet-logger-${stamp}.csv`, toCsv(rows()), 'text/csv'); set('exported', { n: rows().length, at: Date.now(), snooze: 0 }); }
    if (b.dataset.a === 'later') { const ex = get('exported', {}); ex.snooze = Date.now() + SNOOZE_MS; set('exported', ex); }
    if (b.dataset.a === 'wcsv') download(`duet-weekly-${stamp}.csv`, toCsv(wrows(), WCOLS), 'text/csv');
    if (b.dataset.a === 'text') download(`duet-texts-PRIVATE-${stamp}.json`, JSON.stringify(texts(), null, 1), 'application/json');
    if (b.dataset.a === 'tags') {
      const t = prompt('Tags for the next rows, key=value;… (e.g. memory=off;pastchats=off;effort=medium)', get('tags', ''));
      if (t != null) set('tags', t.split(';').filter(p => /^[\w-]+=[\w.-]+$/.test(p.trim())).join(';'));
    }
    if (b.dataset.a === 'clear' && confirm('Delete all logged rows and texts from this browser? Export first.')) { set('rows', []); set('texts', {}); set('wrows', []); }
    paint();
  }, true);
  paint();
  };
  // the page UI needs the DOM: run the rest once the page has loaded (as @run-at document-idle did before)
  if (document.readyState === 'complete') main(); else window.addEventListener('load', main, { once: true });
})();
