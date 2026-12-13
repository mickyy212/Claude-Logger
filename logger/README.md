# Duet logger (Phase 1)

A Tampermonkey userscript that logs the cost of every prompt sent on claude.ai, with no Claude steps and so no usage. Part of [predictive-system-plan.md](../predictive-system-plan.md).

## Install

Easiest: tell Claude `From Repo: https://github.com/mickyy212/Claude-Logger Recall Duet Script Logger Install` ([INSTALL.md](INSTALL.md)). By hand:

1. Install Tampermonkey in Chrome, then turn on **Allow User Scripts** (Tampermonkey icon → Manage extension; Chrome 138+).
2. Open `logger/duet-logger.user.js` on GitHub, click **Raw**: Tampermonkey offers to install it.
3. Open claude.ai. A small **Usage** box sits bottom right: the version, last turn's cost (A) and the row count.
4. Check the box shows the newest version. From v0.1.2 Tampermonkey updates it by itself (`@updateURL`); for an older copy, reinstall from Raw once. GitHub's Raw page can lag ~5 min after a push.

## What it logs per prompt

Usage before (at send) and after (3 s and 12 s after the reply ends; `late_delta` = any change between the two), chat size before the prompt (`ctx_k` = 38k + the conversation's characters ÷ 4, tool outputs included, from claude.ai's conversation data), minutes since the last prompt in that chat (`cold` = 1 after 5 min), reply seconds, tool steps (`steps_est` = tool calls in the reply + 1, same source), reply length, artifact made, attachments, model, and prompt features (length, words, fixed keyword groups, URL, question). `other_usage` = 1 if usage moved while nothing was being sent in the last 15 minutes. `reset` = 1 if the 5h window reset during the turn (usage fell, or the reset time jumped by over 30 min). Tag `src=api` = ctx/steps/reply size from the conversation data; `src=dom` = page fallback (rougher). From v0.1.3: `w_before` / `w_after` / `w_cost` = the weekly limit's reading at the same moments. `w_cost` is usually 0, because the weekly figure moves in steps that take many turns, so never add it into the 5h `cost`.

## Box and estimate (v0.2.0)

The **Usage** box looks like the ETA box. While a turn logs it shows `est 0.2% (0.0%–0.6%, followup)`; after it, `last: 0.1% vs est 0.2%` in green (**in range**) or red (**out of range**, ±0.05 tolerance as in score.js; cut turns say `cut`). From v0.3.0 the estimate comes from `logger/usage-model.js`, the same model as the site's predictor: score.js's kinds, a measured prior per kind, pulled toward this browser's own logged turns of that kind (weight n/(n+4); range = 20th–80th percentile, blended, at least ±0.1). The box says `from N of yours` once it has learned from your turns. Edit `usage-model.js`, then run `node logger/sync.js` to copy it into the userscript, and bump `@version` and `V`. (v0.2.x used `browser-calibration/logger-fit.json`, re-read from the repo hourly.) Each row keeps it: `est_pct`, `est_lo`, `est_hi`, `est_kind`. From v0.2.1 the box also shows the turn's weekly cost, `≈W +0.02%` = cost ÷ the 5h-per-weekly-point rate (from one long span in this browser (5h used ÷ weekly rise, once weekly has risen 1 point; hover shows it and its range), else Duet's measured 6.1).

## Tokens per turn (v0.4.0)

From Maude's review (maude/review.md, fix 1: measure tokens, not percent). The usage reading moves in 0.1 steps while a typical turn costs about 0.2, so one turn's read cost can be 50% off from rounding alone. From v0.4.0 every row also carries the turn's tokens, counted from claude.ai's conversation data (chars ÷ 4, in thousands):

- `tok_read_k`: context re-read, summed over the reply's model calls. Each tool call ends one call and starts the next, which re-reads the 38k start, the earlier turns and this turn so far.
- `tok_new_k`: new input: the prompt, then each batch of tool results.
- `tok_out_k`: what Claude wrote: text, thinking and tool calls.
- `wtok_k` = 0.1 × read + new + 5 × out: the token-priced size of the turn (cached reads cheap, output dear; a guess at the weights, refitted later).

`node logger/tokens.js` fits **rate = Σ cost ÷ Σ wtok_k** over the clean rows (no reset, no other usage, reply read in full) and writes `browser-calibration/token-rate.json`. The rounding stays about ±0.05 per turn while the total grows, so over a few points the rate is precise, and `wtok_k × rate` gives every row a cost far finer than 0.1. It prints the error bar (bootstrap, 1 SD), how close token-priced costs come to the readings, the always-the-median baseline, and with 30+ rows a refit of the three weights. `--rows` lists every row; `--self-test` checks the maths on made-up rows with a known rate. The box shows `tok 0.13%` beside the read cost once this browser's own clean rows add up to 2 points (before that, `12.3k tok`). Cut turns (`part=1`) count the reply so far only and are left out of the rate.

## Live estimate (v0.5.0)

The estimate at send only has the prompt's words, which can't tell a one-line answer from an eight-step job. Once the reply is running, the steps it takes say far more: in the first 41 clean turns, every turn with no tool call cost 0.0–0.4 (median 0.1), while turns that made a tool call cost 0.4–1.5 (median 1.1), and 8+ steps 1.4–3.3. So every 4 s while a reply runs, the logger reads the conversation data (a claude.ai fetch, no Claude usage) and shows a second line in the box: `live 0.1% (light so far)` or, from the first tool call, `live 1.1% (0.4–1.5%, tool turn · 1 tool call)`, moving up a band as calls pile up (bands 1 / 2 / 3 / 4+ / 8+ steps, `UsageModel.live` in usage-model.js; own turns take over from the priors as they pile up). Once this browser has a token rate (see above), the range also can't fall below the token-priced cost so far. The row keeps the estimate that mattered: the first one that saw a tool call, else the last light one (`live_kind`, `live_steps`, `live_pct`, `live_lo`, `live_hi`, `live_s` = seconds after send). score.js grades it as `LIVE (during reply)`. Cut turns get no live estimate. Tested on a mock claude.ai page only.

**v0.5.2 fix:** on the real site the conversation data only fills in once the reply has ended, so v0.5.0/0.5.1 saw the first tool call only seconds before the end (export of 12 Dec 14:28: 60 of 63 s, 33/33, 65/67, 92/96, 15/15). The logger now also reads the reply's own stream as it arrives (it wraps the page's `fetch` and reads a copy of each completion response for `tool_use` blocks; the page reads the original untouched) and the page's tool rows, polled every 2 s, and takes the most tool calls any source shows. The row's tags say which source saw the tool call first (`livesrc=stream|page|data`); if real rows never say `stream`, claude.ai's stream differs from the guess and needs a look. Mock-page test: tool call seen at 4 s of a 15 s reply via the stream.

**v0.5.3 fix:** on real claude.ai v0.5.2 never read the stream (export 12 Dec 14:45: livesrc=stream on 0 of 4 rows) and once called a light 0.1% turn a tool turn at 2 s. On a mock page that keeps its own copy of `fetch` at load, v0.5.2 shows exactly both faults. v0.5.3 installs the network hook at `document-start` (before the page's scripts), wraps `fetch` and `XMLHttpRequest`, notes `EventSource`/`WebSocket`, and reads any same-origin `text/event-stream` response, not only URLs named `/completion`. The page fallback no longer counts tooltips or plain text lines, only tool-row elements and buttons labelled like a tool step, and must see them on two polls in a row. Diagnostic tags (no text): `hook=ok|lost|off` (lost = the page's fetch was no longer ours at send), `net1..net4=<fetch|xhr|es|ws>-<METHOD>-<path with ids as X>-<sse|json|text|bin|none>`, and `sse_ev`, `sse_tool`, `sse_types`, `sse_blk` (what the stream parser saw). Mock test: tool call seen from the stream at 4 s of a 16 s reply; light turn with a tooltip stayed light.

**v0.8.0 (model v2, go-aheads):** a reply of 1–4 words with no keywords ("yes", "go") in a chat where an earlier turn asked for real work (build, code, repo, web…) is now read as a **go-ahead for a planned job** (`est_kind=goahead`): it starts from that task's prior and learns from your own go-ahead turns, and its range never tops out below the plan's. Before, these were priced as plain follow-ups (~0.3, top ~1.4) though they cost 2–12.6 points and held 43% of the 13 Dec game-dev usage. Replayed on the 124 trusted turns (other chats only): interval score 7.69 → 7.15, usage above range 42% → 37%. The biggest go-aheads (7.5–12.6) still land above the range. Box shows the new kind name; nothing measured changed.

**v0.7.3 (display only):** a gold bar to the right of the coin headline shows the current 5-hour usage (red at 90%+), like claude.ai's own usage bar. Refreshed on every reading, idle polls included. Nothing measured changed.

**v0.7.2 fix (ETA only):** a send that lands after the reply has stopped streaming (during the 3 s quiet wait or the after-readings) no longer marks the ETA timing `cut=1`; the timing ends at the last streaming. Usage columns unchanged. Found in the first real v0.7.1 rows (12 Dec 16:26).

**v0.7.1:** the repo is now `mickyy212/Claude-Logger` (renamed from Duet-, 2026-12-12): update and download links point there. Nothing else changed.

**v0.7.0 (ETA, silent):** the logger also times every reply (ETA = reply time). Nothing changes in the box; the turn CSV gets 18 `eta_*` columns at the end and the weekly CSV 4, kept apart from the usage/coin columns, with their own model (`eta/eta-model.js`, v2 priors fit on 125 logged turns), trust flag (`eta_ok`) and flags (`eta_flags`). See [eta/README.md](../eta/README.md). Old exports still import (padded). Mock test: clean, cut and no-stream turns flagged right; weekly ETA totals filled; box text identical to v0.6.3 apart from the version.

**v0.6.3 fix (measuring):** claude.ai's usage figure lags, so a turn's last +0.1–0.2 often lands after its 12 s after-reading. v0.6.2 took that late rise for usage from another device and flagged every turn in the next 15 min `other_usage=1` (export 12 Dec 16:00: every coin-mode row untrusted). Now an idle rise within 3 min of a turn's end is added to that turn's `cost`, `after` and `late_delta` (tag `late_idle=<added>`); only rises 3+ min after the last turn count as other usage, and the flag window is 5 min (was 15). Already-logged rows are unchanged. Mock test (time scaled): v0.6.2 flagged the next turn, v0.6.3 folded the lag into the turn before and still flagged a real later rise.

**v0.6.2:** the gold coin amount is the box's top line (live, else estimate, else last turn's cost).

**v0.6.1:** the coin amount in the box is large (15 px) and gold.

**v0.6.0:** display only: the box shows `est`, `live` and `last:` in Claude Coins with the % beside them (1 coin = 0.593% of the 5-hour limit, coin/runs.csv); the import reminder now waits for 50 turns, or 10+ turns and 2 days. Nothing measured changed.

**v0.5.8:** the first real v0.5.7 rows (export 12 Dec 15:34) **confirmed the live estimate works**: on a weather tool turn the tool id was found 3 s into a 29 s reply (`livesrc=rpc`, `rpc_s=3`). The reply is `data:` lines of base64 protobuf (`rpc_bj=0`, ids found by scanning the decoded bytes). Fix: a cut turn (next send before its row is written) read the next turn's rpc counts; the counts are now copied at the next send.

**v0.5.7:** the first v0.5.6 rows (export 12 Dec 15:28) showed ~30 `data:` lines per reply, none JSON, each starting with letters (`rpc_shape=aaaac_aaaaaa`): the payload looks base64-encoded. A non-JSON `data:` body is now base64-decoded (standard or url-safe); decoded JSON goes through the same type/key/tool-start parsing, and any decoded text is scanned for tool ids. Tags: `rpc_b64` (lines decoded), `rpc_bj` (of those, JSON), `rpc_dshape` (shape of the first decoded payload). Mock: base64 JSON with a `server_tool_use` block 1, base64 light 0, base64 protobuf with a tool id 1.

**v0.5.6:** the first v0.5.5 rows (export 12 Dec 15:23) showed the `claudeai_rpc` reply is text (first byte `d`, type reported as binary, no frames) with no tool ids and no `tool_use` word, even on a web tool turn; the `turnstatus` element also showed on a light turn, so v0.5.6 drops it. To learn the format, the rpc text is split into lines; `data:` and bare JSON lines are parsed. Tags, fixed words only: `rpc_ev` (event names), `rpc_types` (JSON `type` values at any depth), `rpc_keys` (top-level keys), at most 12 each; `rpc_shape` (first 12 chars as letters a / digits 9 / symbols coded); `rpc_ln`, `rpc_js` (lines, JSON lines); `rpc_st` (events whose types mention tool and whose own type reads like a start, counted as tool calls). Mock: text stream with a `tool_call` block 1, light text 0; reply text never appears in tags.

**v0.5.5 fix:** the first real v0.5.4 rows (export 12 Dec 15:15) said `hook=ok` and showed the reply going out as a POST to `claudeai_rpc` (content type `sse` on some turns, `bin` on others, including a web tool turn), but the stream parser found no tool. v0.5.5 reads every same-origin `claudeai_rpc` response as raw bytes and counts distinct tool-use ids (`toolu_…`, `srvtoolu_…`), which appear the same in JSON and protobuf; ids already seen on the page (a reloaded chat history) don't count. Tags, counts only: `rpc` (responses read), `rpc_ct`, `rpc_kb`, `rpc_fr` (Connect-style frames), `rpc_f0` (first byte), `rpc_ids`, `rpc_kw` (word tool_use, diagnostic only), `rpc_s` (seconds to the first tool). The page fallback also counts a `turnstatus` element in the reply as a tool call (`status_s=` when it first showed). `livesrc=rpc|status` name these sources. Mock: tool ids found in a framed binary reply (2) and an SSE reply (1); a light reply and a repeated history both read 0.

**v0.5.4 fix:** the first real v0.5.3 rows (export 12 Dec 14:57) said `hook=lost` and named no reply request, only telemetry (`event_logging`, `rum`): another script replaces `window.fetch` after the logger, and the reply is sent through a fetch that never passes the hook (a mock page that takes a clean fetch from an iframe reproduces exactly this). v0.5.4 wraps the fetch of any same-origin iframe (`how=ifr`), re-wraps `window.fetch` whenever it stops being ours (`rewrap=n`), notes each request once through nested wrappers, and adds `res1..res4` from the browser's own resource list (every `/api/` request this page made in the turn, whatever fetch it used, longest first, with seconds), `wk=` (Workers started), `sw=` (service worker in control) and `dom=` (data-testid names inside the reply, to learn how tool rows are marked). Path segments keep hyphenated words and `v1`-style versions; anything else with digits stays `X`. Mock: v0.5.3 showed hook=lost and saw only telemetry; v0.5.4 saw the reply through the iframe (`net1=ifr-POST-…completion-sse`) and the tool call from the stream at 4 s of 16 s.

## Import reminder (v0.3.1; thresholds since v0.6.0)

Imports are the only step that uses Claude usage, so the box asks for one only when it's worth it: an amber **Import due** line appears after 50 turns since the last **CSV** export, or after 10+ turns once 2 days have passed. Clicking **CSV** resets the count; **later** hides it for 6 hours. The header shows `N since export`.

## Weekly track (v0.1.3)

Weekly usage is logged separately from the 5h cost. Every reading (before and after each turn, plus the idle poll each minute) adds the 5h usage spent since the last reading to a running tally, counting a new 5h window from 0 after a reset. When the weekly figure changes, one row goes into the weekly log, and the tally starts again:

`w_from`, `w_to`, `w_delta` (the tick), `five_used` (5h points spent since the last tick, from any device), `turns` and `chats` (sent from this browser in that time), `mins`, `five_per_w` (5h points per 1 weekly point, the conversion rate to fit), `other_usage` (usage moved while nothing was being sent here), `reset` (the weekly window reset: no ratio).

The tally lives in Tampermonkey storage, so several open claude.ai tabs share one count and don't log the same tick twice. The panel shows the weekly % and the 5h spent since the last tick. Export it with **weekly CSV**; `import.js` recognises it by its header and merges it into `browser-calibration/logger-weekly.csv`. The first tick after install only starts the tally, so its `five_used` covers part of a step: skip the first row per browser when fitting.

## Privacy

- Prompt text is kept only in this browser's Tampermonkey storage (for nearest-prompt matching later). The **texts (local)** button exports it as a PRIVATE json: never commit that file.
- The **CSV** export has numbers, a 6-character chat hash and fixed keywords only.
- `node logger/import.js <file.csv>` merges an export into `browser-calibration/logger.csv` and refuses the whole file if any cell is free text. Run it before every push.

## Buttons

- **CSV**: download the rows for the repo.
- **weekly CSV**: download the weekly ticks for the repo.
- **texts (local)**: download prompt texts (private).
- **tags**: `key=value;…` added to the next rows, e.g. `memory=off;pastchats=off;effort=medium`.
- **clear**: delete rows, weekly ticks and texts from this browser (export first).

## Phase 1 gate

Run it beside tracker mode for one session: logger and tracker should agree within 0.1 pts on 10 turns. Tracker readings land inside the logger's gaps, so compare the logger's `cost` with the tracker's A minus its reading step.

## Known limits (v0.1.3)

- v0.1.0/0.1.1 rows: every turn was flagged `reset=1` (the reset time shifts slightly between calls), so `cost` was empty; `import.js` repairs these (tag `fix=reset`). Their `ctx_k` (flat 38) and `steps_est` (always 1) are not usable.
- The conversation-data address is claude.ai's internal one; if it changes, rows fall back to `src=dom`.

- Page selectors (send button, stop button, reply container, model name) are guesses at claude.ai's current markup; if `steps_est`, `model` or `secs` look wrong in the first rows, they need a fix.
- Only prompts sent from this browser are logged. Use on other devices shows up as `other_usage`, not as rows.
- A prompt sent while the previous turn is still being logged cuts that turn short: it takes its after-reading at once and gets the tag `cut=1` (its `late_delta` is empty). v0.1.0 dropped such prompts.
