# Duet usage meter — handoff (one page)
Updated 2026-12-12 23:18 ET (account B). Chat closed 23:17 (Closing Now). **New account taking over? Read TAKEOVER.md first.** Keep this file to about one page: every session reads it first. Full history, old
rules and every past measurement are in `handoff-archive.md`; open it only for a specific detail.

## STANDING RULES
- **Logger update = link only** (Joey, 2026-12-13 01:37): when the userscript changes, give just the install link, nothing else: https://raw.githubusercontent.com/mickyy212/Claude-Logger/main/logger/duet-logger.user.js
- **"Closing Now"** (Joey, 2026-12-12 14:42): push all new relevant data and changes to both branches (permission granted), update handoff.md CURRENT STATE / NEXT / CHANGELOG so the next chat can resume from the repo alone, move anything this chat set up that lives only in the chat (reminders, scheduled check-ins) into a standalone scheduled task or into handoff.md, then give Joey the prompt for the next chat. Assume the chat will be deleted and can't be referenced later.
- **Short start replies** (Joey, 2026-12-12 15:12): the first reply in a new chat ("Recall repo USAGE") is short:
  a few lines each for where things stand, what's next, what's needed from Joey. No long recaps.
- **Push permission granted** (Joey, 2026-12-11 14:34): push without asking or showing the diff. Push to both
  `claude/project-thread-w7kn1k` and `main`, identical. The repo is public: never commit `data/`, `state/`,
  prompt text, usernames or emails.
- **Lean mode is the default** (Joey, 2026-12-13 14:26): read only named files, push once at the end, no check-through on
  low-risk edits, batch edits, no browser when a script/API works. Tool steps drive cost (~0.17% each); see CLAUDE.md "Lean mode".
- **Warn and wait** before anything predicted to cost over 10% of the 5-hour limit.
- **New chat** when a chat passes ~60 messages or a short reply costs 1%+. Before switching, update CURRENT
  STATE below, push, then tell Joey it's safe to /clear.
- **Measuring is the logger's job.** The Tampermonkey logger records every claude.ai turn at zero usage.
  Claude takes no usage readings itself unless a test needs them.
- **Tracker mode is RETIRED** (2026-12-12, Maude review fix 8): it cost two readings per turn and the logger
  now does the same job for free. If Joey says "Tracker On", remind him of this and ask before doing it.
- **Test chats** opened for a measurement are renamed `delete` after their after-reading; never rename Joey's
  real chats.
- **Coin weekly rule**: the Claude Coin test runs every Monday (scheduled task, Mondays 14:23 ET, Claude in
  Chrome on Joey's computer). If it fails, tell Joey and redo it that week. See coin/TEST.md.
- **Star Sovereign workers** (Goofy, Alex): their ETA mode, Opus 1–5 rating and Opus-vs-Sonnet rules are RETIRED (Joey
  16:35); `enable coin mode` (STAR-SOVEREIGN-REF.md, copied into their repo) replaces them. Their work always needs Joey's permission.
- **Claude Coin is the main feature** (Joey, 2026-12-12 15:53). `Claude Coin enable` → **v3 (Joey 16:30): no coin line in
  chat for normal replies** (the Usage box shows coins + a gold 5-hour bar); only big tasks (5%+ of the 5-hour limit ≈ 8.4
  coins, or range top over 10% of 5h) get the full estimate + typed `Continue? yes / no`. Exports every 2–3 days.
  **ETA likewise (Joey 16:32):** only when a task is expected to take 5+ min, add `ETA ~N min (range a–b min)` + typed yes/no; 30+ min → also a `⚠ Long task` warning line.
  `Claude Coin disable` stops it. See coin/COIN-MODE.md.
- **Per export**: `node logger/import.js <csv>` → `node logger/score.js` → `node logger/tokens.js` → `node eta/score.js` → commit →
  `node browser-calibration/batches.js` → commit batches.json → push both branches.
  Then check the rough coin sizes in STAR-SOVEREIGN-REF.md against the new data; if any shifts 20%+, update it here
  and (with Joey's OK) in StarSoverign2's coin mode paragraph on main/art/story-writer (AI_TOOLKIT/START_HERE.md) + handoff (handoff.md).

## CURRENT STATE
- **At close 14:31 13 Dec (lean-mode chat):** usage analysis of logger.csv (285 turns): ~32% of prompts were light enough for free ChatGPT but only 8% of usage; cost tracks tool steps (~0.17%/step), 8+ step turns = 61% of usage, context barely matters below ~150k. **Lean mode** is now default here (CLAUDE.md) and in StarSoverign2 `AI_TOOLKIT/START_HERE.md` on main/art/story-writer (Joey OK'd the push); there it tells Joey `Lean mode: suggest OFF ... yes / no` before cross-file bug hunts, unread game areas, stats/odds/timers/save keys, big refactors. Logger still OFF for Duet work. No scheduled tasks or reminders set.
- **Logger OFF for Duet work (Joey, 13 Dec 14:14 ET, Tampermonkey toggle).** Rows and weekly ticks will be missing while it's off: expect a weekly jump at the first tick after it's back on (not a reset, not other usage). Note the back-on time here when Joey says it's on again.
- **At close 14:15 13 Dec:** logger **v0.8.0 FROZEN** (Joey 13:49) until ~50 trusted v0.8.0 rows (19 now). This chat: 13:41 export imported + scored; site got hand-written insight panels (Findings + ETA tabs: refresh both each export), a Mint vs Dynamic coin panel, and a Future coins section + coin/future-coins.html explainer (made-up numbers). Offline tools: logger/live-replay.js (live estimate variant D beats the median overall, not on 12 Dec rows); eta/score.js now grades Claude's stated ETAs against the turn after yes (5 rows: stated 11–20 min, ~10× too long) and reports a go-ahead ETA CANDIDATE (3.07 = ties the median 3.07; logged ETA 3.62). No scheduled tasks or reminders set in this chat. Next = Joey's next export.
- **Export 13 Dec 13:41 imported** (first v0.8.0 rows, 35): +40 turn rows (285), +41 weekly ticks (251). Go-ahead kind 5/6 in range; v0.8.0 rows 23/35 in range (7 above). Scorecard 143 trusted: NEW 6.91 vs median 6.63 (gap shrinking). Tokens 22.39%/1M wtok r=0.91 (94 rows). ETA 57 clean, 3.62 vs median 3.07; 20 of 35 new rows hidden-tab. Site Findings tab now has a dated "Latest export: insights" panel: refresh it by hand each export.
- **At close 01:38 13 Dec:** logger **v0.8.0** on GitHub (both branches) and **live in Joey's Tampermonkey 01:37 ET** (rows from then on are v0.8.0; model v2: a 1–4 word go-ahead after a task turn is `goahead`, priced from the task's prior). Export 01:25 imported + scored (245 rows / 210 ticks); game-dev findings (13 Dec: median turn 1.0 vs 0.4 building Duet; 2+ pt turns = 69% of usage; 1–4 word go-aheads = 43%; 2 of 13 big turns in range) are in Joey's Claude artifact "What the game-dev prompts tell us". Plan unchanged: gather normal data. No scheduled tasks or reminders set.
- **At close 23:17:** Joey's plan: gather normal data for a good while (no coin talk). Next = his export → scoring.
  Previous close 23:07: logger **v0.7.3** on GitHub (gold 5-hour bar; v0.7.2 ETA cut fix). **v0.7.3 live in Joey's
  Tampermonkey 23:09 ET** (rows from then on are v0.7.3). Coin mode v3 = `enable coin mode`
  (silent unless 5%+ / 5+ min; warnings at 10% / 30 min). Star Sovereign now uses it, **on by default** there with the rough coin sizes copied in (all 4 branches, 23:16).
  No scheduled tasks or reminders were set in this chat. Next export: first real test of ETA (need ~20 clean timings).
- **Export 16:26 (first v0.7.1 rows, 2):** ETA columns arrive and import fine; weekly eta_* filled. Both rows untrusted for
  ETA: 'capital' reply flagged cut=1 though it had finished (next send landed in the after-wait) → **fixed in v0.7.2**
  (mock-tested); weather turn hidden=1;nostream=1 (tab hidden), live ETA fired at 9 s. v0.7.1 rows still other_usage=1:
  idle stamps left by v0.6.2 in the 5 min before install (should clear). Scorecard 76 trusted: LIVE during reply 4.26
  beats median 5.79 (25 rows); tokens r=0.89 (27 rows).
- **Repo renamed Duet- → Claude-Logger (16:22, Joey 16:09)** via Chrome. Links in the repo updated, logger v0.7.1 (new
  update URL), **live in Joey's Tampermonkey 16:24 ET**. Site: https://mickyy212.github.io/Claude-Logger (old /Duet- address is gone). Old git URLs redirect.
- **ETA merged in (v0.7.0, 16:35, Joey 16:09):** the logger times every reply silently: 18 `eta_*` columns at the end of
  the turn CSV, 4 in the weekly CSV, nothing in the box. Duet-ETA's model moved to eta/ (v2 priors from 125 logged
  turns + step priors for a live ETA); old tracker in eta/legacy/. Site: one site, ETA on its own tab `#eta` (Joey
  16:11), fed by eta/score.js → eta-scorecard.json. Usage/coin numbers never mix with ETA. See eta/README.md.
- **Direction (from Maude's review, maude/review.md):** cost is decided by the number of tool steps, which isn't
  known before send. Done: (1) token cost, (2) honest scoring, (8) less overhead, and a **live estimate**
  (Claude's own idea, not in the review) that updates once the reply shows its first tool call.
- **Logger v0.5.0→v0.5.2** (v0.5.0 pushed 14:10; v0.5.2 14:45, see live fix below): every 4 s while a reply runs it reads
  the conversation data and shows `live X% (light so far | tool turn · n tool calls)`, bands 1/2/3/4+/8+ steps
  (UsageModel.live, priors from the 41 clean api rows). Row keeps live_kind/steps/pct/lo/hi/s; score.js grades
  it as `LIVE (during reply)`. Simulated on the 41 rows (optimistic: priors from the same rows): 78% in range,
  width 0.66, interval score 2.76 vs always-the-median 80% / 1.40 / 3.40 = the first thing to beat the baseline.
- **Tokens (v0.4.0+)**: rows carry tok_read_k / tok_new_k /
  tok_out_k / wtok_k. `logger/tokens.js` fits % per 1k weighted tokens (needs v0.4.0 rows; none yet).
  Unverified: tool_result blocks assumed inside the assistant message (as steps_est already assumes).
- **Scoring** (score.js, 13:55): NEW is graded leave-one-chat-out; a SCORECARD compares models with baselines
  (median, last turn, fixed 0–0.45) on interval score, width, usage above range, heavy turns. Writes
  browser-calibration/scorecard.json. First result on 53 rows: **no model beats "always the median"** yet
  (NEW 3.57, median 3.13; heavy turns 4/14 vs 9/14).
- **Trusted data only** (14:25): site, box and score.js count only UsageModel.trusted rows (22 of 73, 4 chats); raw logger.csv unchanged.
- **Data**: 73 rows, all 12 Dec, one person, Opus 5.5 Medium, 9 logger versions, mostly Duet-building chats.
  Needs normal everyday use. Maude suggests freezing the logger version per data batch.
- **Claude Coin**: 0.098% of a Pro week per coin (1021/week ±7.8%), run r20261212c. First Monday run
  2026-12-14. Open: three 0.3 actions unexplained (reply_ok now checked). Maude: add a basket (tool action,
  long-chat action), log reply size.
- **5h ↔ weekly conversion**: 1 weekly pt ≈ 6.1–6.3 5h pts, one day only. ON HOLD. Plan if Joey approves:
  tick-to-tick readings in the logger, long no-reset stretches, across days/models, ± on site.
- **Logger open bugs**: files-only turns cut by a quick send (v0.1.7 bug, fix untested); a message sent mid-turn
  is folded into that turn on claude.ai, so the logger splits it into two rows (fix idea: merge).
- **Duet-ETA** is merged into eta/ (logger v0.7.0+); the Duet-ETA repo itself is left as it was.
- **Site**: https://mickyy212.github.io/Claude-Logger (index.html; coin tab #coin). Accuracy tab shows the scorecard (scorecard.json).

- **Account handover (14:40)**: a new Claude account takes over while the old one's weekly usage resets. The
  Monday coin task (trig_01MkE6Kz8GkjXJd21EAUigpW, Mon 14:23 ET) still lives on the OLD account: check Monday that
  coin/coin.csv got a row; if not, run `Recall Duet Coin Test`. Account B also has a one-off scheduled task "Duet:
  Monday coin check" (trig_01Bx3XiEFo7MYC6LUbYjSgWa, Mon 2026-12-14 16:15 ET, cloud, push) that only reports.
- **The logger's Chrome is now on the NEW account only** (Joey, 14:28). Rows from 14:27 on (chat 5p1s8a onward) are
  account B; weekly jumped 98.2 → 2.3 there (logged as reset=1). Rows before are account A. Both are **Pro**. Joey won't
  type tags: `browser-calibration/accounts.json` lists switches by row id and import.js tags new rows acct=/plan=.
  Add a line there if he changes account/plan. Check A vs B costs match before pooling.
- **Export 14:28 findings**: (1) tokens track cost well: 5 tool turns, % per 1k weighted tokens 0.0115–0.0154,
  r=0.98 (only 5 rows). tok_new_k is tiny (0.5–3k) on tool turns: tool results may not be counted, check JSON.
  (2) **Live estimate fires too late**: live_s ≈ total reply secs on all 5 tool turns (60/63, 33/33, 65/67, 92/96,
  15/15), so the conversation data seems to update only when the reply ends. **Fixed in logger v0.5.2 (14:45,
  mock-tested only):** reads the reply stream (fetch wrapper, clone, tool_use content_block_start) + page tool rows,
  every 2 s; tag `livesrc=stream|page|data`. Next export: check rows say livesrc=stream and live_s ≪ secs. Live rows
  from v0.5.0/0.5.1 are end-of-reply only: grade them apart (score.js doesn't yet). Built-in browser can't run JS on
  claude.ai, so the real stream format is unverified.

- **Export 15:44 (first v0.5.8 rows, 6):** live tool id caught early on every turn (4–9 s of 8–91 s; livesrc=rpc).
  On the 6 real rpc rows: 3 in range, 3 **below** (one quick tool call such as a Bash line or AskUserQuestion menu
  costs 0.1–0.3, but band 2 says 0.33–1.96). Fix idea: band 2 low end ~0.1. Scorecard 73 trusted: **LIVE during reply
  3.20 BEATS median 5.46 on 22 rows** (mixes old end-of-reply rows). tokens r=0.85, 21.4% per 1M weighted (24 rows).
  **Coin mode menu confirmed (export 15:47):** AskUserQuestion ends the logged turn at the menu; the work after "yes"
  shows only as a gap between rows (animation: menu row 0.1, then 51.5→53.7 unlogged ≈ 2.2, total ≈ 2.3% = 3.9 coins vs
  estimate 7.2, below range 5.3–10.4). **Fixed 15:51: coin mode now uses a typed yes/no** (Joey chose it). First typed pair (export 15:50): estimate turn
  0.1 + work turn 0.4 = 0.5% (0.8 coins) vs estimate 1.6 (range 0.5–3.3): in range, high. Recent rows in this chat all
  carry other_usage=1, so they don't count as trusted. Cause: usage figure lags; the idle check took the turn's late
  +0.1–0.2 as other usage. **Fixed in v0.6.3 (16:20):** an idle rise within 3 min of a turn's end is added to that turn
  (cost/after/late_delta, tag late_idle=); flag window 15 → 5 min. Rows logged before stay as they are.
- **Export 15:34 (first v0.5.7 rows, 2): LIVE ESTIMATE WORKS.** Quebec weather tool turn: tool id found at **3 s of a
  29 s reply**, livesrc=rpc, live tool estimate shown at 7 s. Payload = data: lines of base64 protobuf (rpc_b64=28,
  rpc_bj=0). Light turn stayed light, but its row read the next turn's rpc counts (cut turn) → fixed in v0.5.8.
- **Export 15:28 (first v0.5.6 rows, 2):** ~30 `data:` lines per reply, 0 JSON, all starting with letters
  (rpc_shape=aaaac_aaaaaa) → base64 payload. Live still from data. Scorecard 66 trusted: median 5.88 best; LIVE 15 rows.
- **Logger v0.5.7 (15:38, mock-tested):** base64-decodes non-JSON data: lines, then parses JSON / scans for ids.
- **Logger v0.5.6 (15:32, mock-tested):** logs the rpc text's event names, type values, keys and shape (fixed
  words only); counts a start event with a tool type as a tool call (rpc_st); turnstatus check removed.
- **Export 15:23 (first v0.5.5 rows, 3):** rpc read on all (rpc=1-3, rpc_ct=bin, 4-13 kB, rpc_fr=0, rpc_f0=64 =
  the letter `d`, so text, probably `data:` lines) but **rpc_ids=0 and rpc_kw=0 even on the web tool turn**: the tool
  call isn't written as toolu_ ids or `tool_use` in that stream. Live still from data at 13 of 14 s. `turnstatus`
  also shows on a light turn mid-reply (dom=turnstatus.turnstatusclaymark), so it is NOT a tool signal; status_s
  never fired. Scorecard 63 trusted: median 6.01 best; LIVE during reply 12 rows. tokens r=0.82 (14 rows).
- **Logger v0.5.5 (15:25, mock-tested):** reads every claudeai_rpc response's bytes for new tool ids (toolu_/srvtoolu_;
  ids already seen on the page don't count), tags rpc_*; turnstatus element counts as a tool on the page (status_s=).
- **Export 15:15 (first v0.5.4 rows, 4: chat 1gmu3k):** hook=ok on all 4 (rewrap=2 fixed hook=lost). The
  reply goes through a **POST to `claudeai_rpc`**, which the hook now sees: content type `sse` on 2 rows
  (sse_ev=0 and 1, sse_tool=0) and `bin` on the others, including the web tool turn (live came from data at 13 of
  14 s). The resource list (res1..4) never names a completion URL. dom shows a `turnstatus` testid on tool turns.
  Light turns stayed light (2/2). So the stream is reached but not parsed: probably binary (Connect/protobuf-style
  frames) or a different event format. tokens.js: **12 usable rows, r=0.82**, 19.3% per 1M weighted tokens ±16%.
  Scorecard 61 trusted: median 6.08 still best, NEW 6.50, LIVE during reply 2.71 on 10 rows (needs 20).
- **Export 14:57 (first v0.5.3 rows, 3):** light turns now stay light (the false tool call is fixed), but
  **hook=lost on all 3** and no reply request seen, only telemetry (event_logging, rum): another script replaces
  window.fetch and the reply goes through a fetch that bypasses the hook. Web search turn: livesrc=data at 14/17 s
  (late); stricter page check didn't fire. tokens.js: 8 rows, r=0.60. Scorecard 57 trusted: median 6.29 vs NEW 6.98.
- **Logger v0.5.4 (15:20, mock-tested):** wraps same-origin iframe fetch (net=ifr-…), re-wraps window.fetch
  (rewrap=n), res1..4 from the browser resource list (names the reply request whatever fetch it used), wk=, sw=,
  dom= (testids in the reply). Mock page with iframe fetch + telemetry swap: v0.5.3 = hook=lost, only telemetry
  (same as real); v0.5.4 = reply seen via ifr, tool from stream at 4/16 s. **Next export: read res1 (the reply
  path), net1 (did a hook see it, which), sse_*, dom.**
- **Logger v0.5.3 (15:05, mock-tested only):** hook at document-start, fetch + XHR, any same-origin event-stream;
  page fallback ignores tooltips/text lines and needs two polls; tags hook=, net1..4=, sse_*. On a mock page that
  keeps its own fetch, v0.5.2 reproduced both real faults and v0.5.3 fixed them (tool seen at 4 s of 16 s).
  **Next export: read the tags** — livesrc=stream? if not, net1..4 name the real reply request, hook=lost means
  the page replaced fetch, sse_ev=0 means the stream format differs.
- **Export 14:45 (v0.5.2 first real rows, 4 of them):** the stream reader **never fired on real claude.ai**:
  livesrc=page on 3 rows, data on 1, stream on 0. The page fallback did fire early once (egjytx: tool at 9 s of a
  38 s reply), halfway once (30/61 s), and gave a **false "tool turn" at 2 s on a light 0.1% turn** (5p1s8a t5).
  Next fix: log what the fetch wrapper sees (URL/content-type) to find the real stream, and require a real
  tool_use before saying "tool". Tokens: 5 usable rows, correlation **−0.56** (worse than before); tok_new_k still
  tiny on tool turns, so tool results are likely not counted. Scorecard (54 trusted): median still best (6.65 vs
  NEW 7.13); LIVE (during reply) 4 rows, 2.18 but too few. **Scorecard now on the site** (Accuracy tab).

## NEXT
000a. **ETA (13 Dec):** (1) DONE: stated ETA graded vs the next turn (eta/score.js). (2) go-ahead ETA kind: CANDIDATE in eta/score.js ties the median (3.07); ship in eta-model.js + logger v0.9.0 after the freeze only if it beats the median on new rows. (3) refit film (540 s prior vs ~36 s, n=2) and build (64 vs 26 s) priors at the freeze end, once film has 5+ clean rows. Stated ETAs run ~10× long: coin mode's ETA line could be calibrated from these pairs once there are 10+.
000b. **Each export:** also run `node logger/live-replay.js`; refresh the two hand-written panels (Findings, ETA) in index.html.
0000. **Live-estimate fix, tested offline only (logger FROZEN on v0.8.0 until ~50 trusted v0.8.0 rows, Joey 13 Dec 13:49).** `node logger/live-replay.js` replays UsageModel.live variants on logged rows (leave-one-chat-out). Best = D: 10th–90th percentile on tool turns (was 20th–80th, too narrow for the 80% interval score) + own rows of the same kind group (heavy = build/motion/artifact/code/goahead). 92 rows: int.score 5.55 vs current 7.13 vs median 6.60 (BEATS). But split by day: 13 Dec 5.79 vs median 7.72 (wins), 12 Dec 5.01 vs median 4.02 (loses). Designed on this data → confirm on the next export's new rows before putting it in v0.9.0. Band-2 low 0.1 alone changed nothing.
000. **Opus vs Sonnet: TO BE TESTED** (open question, Joey 16:35). Same tasks on both models, logger rows tagged by model
   (the `model` column already records it); compare cost per task kind and per tool step. No model-choice rule until then.
00. **DONE 16:20: other_usage fix = logger v0.6.3** (mock-tested). Next export: rows from v0.6.3 should carry
   other_usage=0 in normal use, some with `late_idle=`; check coin-mode rows now count as trusted.
01. **Next export (first v0.7.0 rows):** run `node eta/score.js`; check eta_secs < secs by ~3 s, flags sensible,
   eta_live filled on tool turns, weekly eta_* filled. Mock-tested only.
0. **Claude Coin v2 (15:58):** logger v0.6.2 shows coins in the box (large gold top line) (display only; import reminder now 50 turns / 2 days);
   coin mode asks only for big tasks. Next: one-step export script (`logger/export.js`), then `est_coin` grading of
   Claude's coin lines, and band-2 live low end ~0.1.
1. **The live estimate works (v0.5.7 real test, 15:34).** v0.5.8 (cut-row fix) pushed 15:42, **live in Joey's Tampermonkey 15:36 ET**. Now: Joey uses Claude
   normally with v0.5.8 (Tampermonkey auto-updates; ?v=058 on the URL if cached) and exports every day or two.
   Check livesrc=rpc on tool turns and no rpc_ids on light ones.
2. **Freeze the logger ~2 weeks now** (Maude fix 3) unless measuring breaks; tag Duet-building chats `meta=1`.
3. Find why tool turns show tiny tok_new_k (conversation JSON with render_all_tools=true) and fix turnTokens.
4. Score the live estimate once 20+ trusted rows have it (v0.5.3+ rows only; older live rows are end-of-reply or
   page-only).
5. Claude Coin mode (coin/COIN-MODE.md): when Joey uses it, compare its estimates with the logger's real cost.

## CHANGELOG
Newest first. Keep the last ~10 lines here; move older ones to the top of the CHANGELOG in handoff-archive.md.
- [Claude web session] 2026-12-13 14:31 — CHAT CLOSED (Closing Now): lean mode in StarSoverign2 START_HERE.md (main/art/story-writer) incl. the switch-off prompt; Logger CLAUDE.md lean block gained the never-cut-context rule. Nothing lived only in the chat. Files touched: CLAUDE.md, handoff.md (+ StarSoverign2 AI_TOOLKIT/START_HERE.md).
- [Claude web session] 2026-12-13 14:28 — LEAN MODE: usage analysis of logger.csv (285 turns; ~32% of prompts free-ChatGPT-able but only 8% of usage; 8+ step turns = 61% of usage) → default lean-mode rules for every chat. Files touched: CLAUDE.md, handoff.md.
- [Claude web session] 2026-12-13 14:16 — CHAT CLOSED (Closing Now): only change was the logger-off note; no scheduled tasks or reminders set. Next chat: confirm the logger is back on and note the time in CURRENT STATE.
- [Claude web session] 2026-12-13 14:15 — LOGGER OFF NOTE: Joey switches the logger off in Tampermonkey during Duet work (14:14) so Duet chats don't enter the v0.8.0 batch. Files touched: handoff.md.
- [Claude web session] 2026-12-13 14:15 — ETA SCORING FIX + CHAT CLOSED (Closing Now): eta/score.js grades stated ETAs against the turn after yes and reports a go-ahead CANDIDATE (not shipped); ETA tab card updated. Nothing lived only in the chat; no scheduled tasks. Files touched: eta/score.js, browser-calibration/eta-scorecard.json, index.html, handoff.md, handoff-archive.md.
- [Claude web session] 2026-12-13 14:12 — ETA TAB INSIGHTS: dated "Latest export: ETA insights" panel on the ETA tab (refresh by hand each export); 3 ETA fixes added to NEXT. Files touched: index.html, handoff.md.
- [Claude web session] 2026-12-13 14:08 — FUTURE COINS (Joey OK 14:06): coin/future-coins.html explainer (hypothetical numbers: mint vs dynamic, task budget, per-model coins + exchange rates, overlap weeks on model replacement) linked from a "Future coins: other models" panel on the coin tab. Plan only: per-model coins / coin/models.csv not built yet. Files touched: coin/future-coins.html, index.html, handoff.md.
- [Claude web session] 2026-12-13 14:05 — COIN MINT vs DYNAMIC (Joey 13:59): coin tab gets a "Mint coin vs Dynamic coin" panel (mint gold = mean of first 4 Mondays per plan+model+action, fixed; dynamic cyan = latest + 4-week rolling; verdict only past 2 × combined error). Rule written in coin/TEST.md. Logic tested in node on fake rows; page not opened in a browser. Files touched: index.html, coin/TEST.md, handoff.md.
- [Claude web session] 2026-12-13 14:00 — LIVE REPLAY TOOL: logger/live-replay.js + browser-calibration/live-replay.json; variant D beats the median baseline overall (5.55 vs 6.60) but not on 12 Dec rows; no logger change (freeze). Files touched: logger/live-replay.js, browser-calibration/live-replay.json, handoff.md.
- [Claude web session] 2026-12-13 13:50 — EXPORT IMPORTED (first v0.8.0 batch) + SITE INSIGHTS PANEL: logger/weekly CSVs imported, score/tokens/eta/batches run; index.html Findings tab gets a hand-written "Latest export: insights" panel. Files touched: browser-calibration/*, index.html, handoff.md.
- [Claude web session] 2026-12-13 01:38 — CHAT CLOSED (Closing Now): v0.8.0 live in Joey's Tampermonkey 01:37; new standing rule "logger update = link only"; nothing else lived only in the chat; no scheduled tasks. Files touched: handoff.md.
- [Claude web session] 2026-12-13 01:40 — LOGGER v0.8.0 / MODEL v2 (GO-AHEADS): 13 Dec game-dev export showed 1–4 word replies after a plan ("yes", "go") held 43% of usage, priced as follow-ups (~0.3, top ~1.4) but costing 2–12.6. usage-model.js: chatKinds/planOf/isGoAhead; a short go-ahead after a task turn takes the task's prior + own goahead rows, est_kind=goahead. score.js fits goahead as its own kind (NEW int.score 7.35→7.07); shipped-model replay 7.69→7.15. import.js accepts goahead. Site ?v= bumped. Joey: update the userscript in Tampermonkey. Files touched: logger/usage-model.js, logger/duet-logger.user.js, logger/score.js, logger/import.js, logger/README.md, index.html, browser-calibration/logger-fit.json, logger-scored.csv, scorecard.json, handoff.md.
- [Claude web session] 2026-12-13 01:25 — EXPORT IMPORTED (first v0.7.3 batch): +64 turn rows (245 total, 28 chats), +56 weekly ticks (210). Scored: NEW per-kind 77% in range but int.score 7.35 vs median baseline 6.70 (no model beats it yet); token rate 22.87%/1M wtok, r=0.90; 5h→weekly 6.06. ETA: 44 trusted timings, logged ETA 55% in range, int.score 4.02 vs median baseline 3.13 (doesn't beat it yet). Files touched: browser-calibration/*.csv, *.json, handoff.md.
- [Claude web session] 2026-12-12 23:35 — DOC FIX + CHAT CLOSED (Closing Now): logger/README.md "Import reminder" now gives the live thresholds (50 turns, or 10+ and 2 days; was the old 25 / 5+ and a day). No code change; nothing lived only in the chat; no scheduled tasks set. Files touched: logger/README.md, handoff.md, handoff-archive.md.
