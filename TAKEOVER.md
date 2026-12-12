# Duet takeover brief — for a new Claude account picking up this project

Written 2026-12-12 14:40 ET by the outgoing session (the account whose weekly usage ran low). Read this once, then
`handoff.md` (one page) is your working file. `handoff-archive.md` holds the full history: open it only for a
specific past detail. Nothing here needs the old account.

## 1. What Duet is, in four lines
Joey wants to know, before he sends a claude.ai prompt, how much of his Claude limit it will use (% of the rolling
5-hour window) and how long it will take. Duet measures that with a free Tampermonkey **logger** in Joey's Chrome,
learns from his own prompts, shows an estimate in a small **Usage** box, and publishes accuracy on a public site.
A side project, the **Claude Coin**, measures each Monday how much work a Claude Pro week buys.

## 2. Links
- Repo (public): https://github.com/mickyy212/Claude-Logger · branches `claude/project-thread-w7kn1k` (default) and `main`,
  kept identical: push to both.
- Site: https://mickyy212.github.io/Claude-Logger (tabs: Claude Coin, How it works, Try it, Accuracy, Findings, Install).
- Logger install/update (Tampermonkey): https://raw.githubusercontent.com/mickyy212/Claude-Logger/main/logger/duet-logger.user.js
- Sister repo (reply time, not usage): https://github.com/mickyy212/Duet-ETA
- Critical review that set today's direction: maude/review.md (visual: maude/index.html)

## 3. How Joey talks to you
- "Recall repo USAGE" = open this repo and resume from handoff.md. "Recall Duet Coin Test" = follow coin/TEST.md only.
  "Recall Duet Script Logger Install" = follow logger/INSTALL.md only (for anyone, never copies Joey's data).
- **"Closing Now"** = push all new relevant data, update handoff.md, move any chat-only reminder into a scheduled
  task, and give him the next-chat prompt. He deletes the chat after, so nothing may live only in it.
- He says **"go on recommended"** to mean: do the next step you proposed. Say plainly what you recommend.
- He likes plain English, short sections, honest numbers (say when a result is weak), and pushes done for him.
- **Push permission is granted**: commit and push without asking (CLAUDE.md). Repo is public: never commit prompt
  text, the claude.ai org uuid, usernames, emails, `data/` or `state/`.
- **Don't change logged data** (logger.csv, logger-weekly.csv, coin/runs.csv rows) unless clearly wise; change how
  it is filtered or shown instead (Joey, 2026-12-12 14:17).
- Warn and wait before anything predicted over 10% of the 5-hour limit. Suggest a new chat past ~60 messages.

## 4. IMPORTANT: a new account changes the measurements
Every usage reading is for **whichever claude.ai account is signed in in that Chrome**. If Joey now uses a
different account (or plan) while the logger runs:
- Ask Joey which account/plan the logger's Chrome is signed into. If it changed, add a line to
  `browser-calibration/accounts.json` (Joey prefers not to type tags; import.js tags new rows from it). Done for
  account b (Pro) from 2026-12-12 14:27 ET. Don't mix accounts when fitting or scoring
  until you've checked the costs match (a different plan has a different limit, so % costs differ).
- The 5h↔weekly rate and the coin are per plan: the coin is defined on **Claude Pro, Opus 5.5**. Don't record a
  coin from another plan as the same series.

## 5. The Monday Claude Coin task (lives on the OLD account)
- Account B (the takeover account) has a one-off report-only task "Duet: Monday coin check" (trig_01Bx3XiEFo7MYC6LUbYjSgWa,
  Mon 2026-12-14 16:15 ET).
- Scheduled task "Weekly Claude Coin test" (id `trig_01MkE6Kz8GkjXJd21EAUigpW`), Mondays 14:23 ET, runs on Joey's
  computer with Claude in Chrome, push notification at start and end. First run: **Monday 2026-12-14**.
- It belongs to the old account. If that account's usage is exhausted or it fails, nobody else gets the alert.
  **Check on Monday afternoon**: if coin/coin.csv has no row dated that Monday, tell Joey and run it yourself with
  `Recall Duet Coin Test` (coin/TEST.md, driven mode if you have Claude in Chrome). Joey's rule: once per week,
  every Monday; redo the same week if it fails. If Joey wants the task on your account, create it from coin/TEST.md.

## 6. Where things stand (2026-12-12 14:40)
- **Logger v0.7.3** (v0.7.3: gold 5-hour bar in the box; v0.7.2: ETA cut fix; v0.7.0: silent ETA = reply time, `eta_*` export columns only, eta/README.md; Duet-ETA merged into eta/; v0.6.3: a late usage rise within 3 min of a turn is that turn's cost, not other usage; box shows coins; v0.5.8: live estimate WORKS: reads claudeai_rpc replies, base64-decodes them, spots tool ids ~3 s in; was v0.5.1 at handover) in Joey's Tampermonkey (auto-updates). Each row: 5h cost before/after, weekly, chat size, steps,
  tokens (`tok_*`, `wtok_k`, v0.4.0+), the estimate at send (`est_*`) and the **live estimate** shown while the reply
  ran (`live_*`, v0.5.0+). v0.4/0.5 were tested on a mock claude.ai page only; **no real rows have tokens or live
  estimates yet.** First job: get an export and check them (section 8).
- **Trusted data only**: `UsageModel.trusted` (logger/usage-model.js) keeps rows from logger v0.1.2+, read from
  claude.ai's conversation data (`src=api`), no usage from elsewhere, whole reply, real cost. Site, box learning and
  score.js all use it. Now **22 of 73 rows, from 4 chats**: thin. Raw logger.csv keeps everything.
- **Honest accuracy**: tested on held-out chats, the before-send estimate gets 50% (site) / 64% (score.js per-kind)
  in range and **does not beat "always guess the median"** (interval score 4.87 vs 3.16). Every miss is a tool-heavy
  turn above its range. Cost is decided by tool steps, unknown before send (Maude's main point).
- **Live estimate** (the bet): once the reply makes its first tool call, it's a "tool turn" (0.4–1.5%), else light
  (0.05–0.25%). Replayed on the logged turns it beat the median (2.76 vs 3.40) but that was optimistic (priors from
  the same rows). It's graded as `LIVE (during reply)` in score.js once 20+ real rows have it.
- **Claude Coin**: 1 coin = 0.098% of a Pro week = 1021 coins/week ±7.8%, one run (r20261212c). Three of the 15
  actions read 0.3 instead of ~0.6, unexplained.
- **5h↔weekly**: 1 weekly pt ≈ 6.1–6.3 five-hour pts, one day only. A plan to tighten it is ON HOLD (handoff.md).
- **Retired**: Tracker mode (the logger replaced it). The Claude Code PC dashboard (`meter/`, 127.0.0.1:3457) only
  applies when working in Claude Code on Joey's PC; skip it from claude.ai.

## 7. Files that matter
| File | What it is |
| --- | --- |
| handoff.md | one-page rules + current state + next + recent changelog. Update it with every push. |
| CLAUDE.md | rules any Claude session in this repo follows |
| logger/duet-logger.user.js | the Tampermonkey logger (bump `@version` and `V` on every change) |
| logger/usage-model.js | the shared estimate model (site + box). After editing: `node logger/sync.js`, and bump `?v=` on its script tag in index.html |
| logger/import.js | merges an export into browser-calibration/logger.csv; refuses free text |
| logger/score.js | grades estimates on trusted rows; scorecard vs baselines → browser-calibration/scorecard.json |
| logger/tokens.js | fits % per 1k weighted tokens → browser-calibration/token-rate.json (`--self-test` checks it) |
| browser-calibration/logger.csv | every logged prompt (raw; numbers + fixed keywords only) |
| browser-calibration/logger-weekly.csv | weekly-limit ticks |
| coin/TEST.md, coin/driven.js, coin/coin.csv | the Claude Coin protocol, calculator, results |
| index.html | the public site (reads the CSVs live) |
| maude/review.md | the critical review and its 8 recommended fixes (1, 2, 8 done; 4 started with the live estimate) |
| STAR-SOVEREIGN-REF.md | the only file Joey's Star Sovereign game-worker chats read; leave it alone unless asked |

## 8. Per export (Joey sends `duet-logger-*.csv` and `duet-weekly-*.csv`)
1. Put each file in its own new folder. `node logger/import.js <file>` for each (stop if it refuses).
2. `node logger/score.js` → quote the trusted count and the SCORECARD lines.
3. `node logger/tokens.js` → does `wtok_k` track cost (correlation; Maude's proxy got 0.95)? Do tool-heavy rows have
   big `tok_new_k`? If tool turns show tiny tokens, the assumption that tool results sit inside the assistant
   message is wrong: look at the conversation JSON shape (`render_all_tools=true`) and fix `turnTokens`.
4. Check the `live_*` columns: do tool turns show `live_kind=tool` within ~5–10 s (`live_s`)?
5. Fetch history (`git fetch --depth=1000 origin claude/project-thread-w7kn1k`), `node browser-calibration/batches.js`,
   commit data + scores, commit batches.json separately, push both branches, changelog line in handoff.md.

## 9. Recommended next steps, in order
1. **Get real data**: ask Joey to use Claude normally for a day or two with the logger (check the box says v0.7.3;
   tag the account if it changed, section 4), then export. Run section 8.
2. **DONE 2026-12-12 14:50: scorecard on the site** (Accuracy tab): baselines next to the model, interval score, and the live
   estimate once it has 20 trusted rows. Keep only trusted rows. Bump `?v=` if the model file changes.
3. **Freeze the logger** for a data window (Maude fix 3): no logger changes for ~2 weeks unless a bug breaks
   measuring; tag rows `meta=1` for chats about Duet itself so "everyday" turns can be scored apart.
4. If the live estimate holds up on real tool turns: make it the headline on the site; consider dropping
   before-send precision in favour of "light / tool turn" (Maude's closing suggestion).
5. Coin: Monday check (section 5); later, Maude's basket idea (add a tool action and a long-chat action as coin-v2).
6. 5h↔weekly conversion plan: still on hold; ask Joey before building.

## 10. Testing without Joey's browser
A mock claude.ai page test exists in spirit: serve the userscript into a page that fakes `/api/organizations`,
`/usage` and `/chat_conversations/...` (growing tool_use/tool_result blocks), with Playwright + Chrome. Use
`page.wait_for_timeout`, not `time.sleep`, or the mocked requests stall. The site can be checked by serving the repo
folder (`python3 -m http.server`) and loading it in a browser; GitHub Pages caches ~10 min.
