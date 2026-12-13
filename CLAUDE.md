# Duet — instructions for Claude Code sessions

The goal of this repo: measure Claude usage per action, and **predict cost (% of the 5-hour limit) and time before a task, within a small margin of error**, focusing on the actions used most often.

## Logger installer
If the request is `Recall Duet Script Logger Install` (any Claude session, anyone's), follow `logger/INSTALL.md` only: skip the start-of-session steps and rules below, and never copy this repo's data.

## Claude Coin test
If the request is `Recall Duet Coin Test`, follow `coin/TEST.md` only: skip the start-of-session steps below. Pushes for it are pre-approved.

## Claude Coin mode
If the user types `enable coin mode` or `Claude Coin enable` (after this repo is added or referenced; one switch covers coins AND ETA), follow `coin/COIN-MODE.md` (v3, Joey 2026-12-12 16:30): **no coin line in chat for normal replies** (the logger's Usage box already shows coins and the 5-hour bar); only for **big** tasks (estimate 5%+ of the 5-hour limit ≈ 8.4 coins, or range top over 10% of the 5-hour limit) reply with the full `Estimate N coins (x% of 5-hour limit)` line and `Continue? yes / no` as typed text (never a menu tool, which hides the cost from the logger), and do the task only after a typed yes. **Same for time** (Joey 16:32): when the task is expected to take **5+ minutes**, add `ETA ~N min (range a–b min)` (the logger records it as `eta_stated_s`) and ask `Continue? yes / no`; under 5 minutes say nothing about time; **30+ minutes** (estimate or range top) → also a plain warning line (`⚠ Long task: about N min`), like the 10% usage warning. `disable coin mode` / `Claude Coin disable` turns it off. Zero overhead: no tool call, no file read, no logging for it.

## Lean mode (default, Joey 2026-12-13)
Data (217 clean logger turns, 13 Dec): cost tracks **tool steps** (~0.17% of the 5-hour limit each), not chat length. Turns of 8+ steps were 23% of turns but 61% of usage; 16+ steps were 7% of turns and 35%. Context size barely matters below ~150k. So in every chat on this repo, by default:
- **Read only what's named.** Start with `handoff.md` alone; open other files only when the task needs them, by exact path and line range where possible. Never `handoff-archive.md` unless a specific past detail is needed.
- **No verification pass on low-risk changes** (docs, handoff, CSV notes): no re-reading or re-running after an edit. Keep the check for code, the logger, scoring scripts and the public site.
- **Push once, at the end** of the task (or at "Closing Now"), not after each sub-task.
- **Batch edits**: make several edits to one file in one pass; run independent reads/commands together.
- **No browser** when the repo, a script or an API can do the step. Browser steps (screenshots, clicks) are the most step-hungry.
- **No exploration**: no listing folders, `git log` surveys or repo-wide greps unless the task needs them; ask Joey one question instead of searching broadly.
- **Short replies**: say what changed in a few lines; no recaps of steps.
**Lean mode never cuts needed context:** always read the code you are about to change and what it calls; if unsure whether a file matters, read it. Suggest `lean mode off` for bug hunts across files, first work in an unfamiliar part of the repo, and changes to the logger, scoring or model code.
If a task will clearly need 16+ steps (~3%+ of the 5-hour limit), say so in one line before starting. `lean mode off` turns these defaults off for that chat.

## At the start of a session
0. **New account or first time here?** Read `TAKEOVER.md` once: what Duet is, how Joey works, what's in flight.
1. Read `handoff.md` (one page: STANDING RULES + CURRENT STATE + NEXT). Open `handoff-archive.md` only for a specific past detail. Then `meter/README.md` (method v3).
2. *(Claude Code on Joey's PC only; skip from claude.ai or a cloud session.)* Make sure the dashboard is running: `GET http://127.0.0.1:3457/api/data`. If it isn't, start it detached so it outlives the session:
   `Start-Process node -ArgumentList "$env:USERPROFILE\duet-meter\server.js" -WindowStyle Hidden`
   The live copy runs from `%USERPROFILE%\duet-meter` (it has the `data/` logs). `meter/` in this repo is the published copy of the code.
3. *(Joey's PC only.)* git/gh may be missing from the shell PATH. If so, prepend `C:\Program Files\Git\cmd;C:\Program Files\GitHub CLI`.

## Rules
- **Short start replies** (Joey, 2026-12-12 15:12): when starting a new chat, keep the first reply short: a few lines each for where things stand, what's next, what's needed from Joey. No long recaps.
- **"Closing Now"** (Joey, 2026-12-12 14:42): push all new relevant data and changes to both branches (permission granted), update handoff.md CURRENT STATE / NEXT / CHANGELOG so the next chat can resume from the repo alone, move anything this chat set up that lives only in the chat (reminders, scheduled check-ins) into a standalone scheduled task or into handoff.md, then give Joey the prompt for the next chat. Assume the chat will be deleted and can't be referenced later. Never keep state only in a chat: whatever matters goes in the repo or a scheduled task.
- **Predict before any non-trivial task** *(Claude Code on Joey's PC, where the dashboard runs; elsewhere give a rough estimate in words)*. Estimate the steps (API calls) from your plan, then call
  `GET http://127.0.0.1:3457/api/predict?cat=<shell|edit|chat|web|agent|look>&steps=<n>&label=<short task>`
  and quote the % and time with their ranges. Each call is logged and later scored against what the turn really used.
  Also add `&prompt=<the user's request, URL-encoded>`. The response then includes `fromPrompt`, a second estimate guessed from similar past prompts. It's logged separately so the two can be compared.
- Warn the user and wait before anything whose upper range is over 10% of the 5-hour limit (raised from 5% by Joey, 2026-12-11 14:45).
- New-chat rule: suggest a fresh session once the chat passes ~60 messages, or when a short reply costs 1%+ (context over ~150k tokens makes every step expensive).
- **The repo is public.** Never commit `data/`, `state/`, prompt text, usernames or emails. Show the user the staged diff and get a yes before every push, unless the user has said "permission granted" for pushing (then push without asking again, also in later sessions).
- Push to both `claude/project-thread-w7kn1k` (the default branch) and `main`, keeping them identical. Add a changelog line at the top of `handoff.md`'s CHANGELOG, in the existing style, and keep that file to about one page (move older lines to `handoff-archive.md`).
- **Browser calibration:** if the user says `start <piece>`, `mid` or `done <piece> [model]`, run `node browser-calibration/run.js <same words>` and reply with its output only: no prediction call, no other reads (see "FOR CLAUDE CODE" in `browser-calibration/WORKFLOW.md`). Pushes from `done` are pre-approved.
- When the predictor code in `%USERPROFILE%\duet-meter` changes, copy it into `meter/` (without `data/` or `state/`).
- **Tracker mode is RETIRED** (2026-12-12, Maude review fix 8): the logger measures every turn at zero usage, and Tracker cost two readings per turn. If the user says "Tracker On", remind them and ask before doing it. The old rule is in `handoff-archive.md` and `browser-calibration/WORKFLOW.md`.
- **Site cache:** when `logger/usage-model.js` changes, bump the `?v=` on its `<script>` tag in `index.html`, or browsers can pair the new page with the old cached model.
- **Test chats:** rename any new claude.ai chat opened for a test to `delete`, only after the test is done and its after-reading is taken, so Joey can remove it later. Never rename Joey's real chats.
