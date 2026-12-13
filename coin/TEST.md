# Recall Duet Coin Test

**Trigger:** `From Repo: https://github.com/mickyy212/Claude-Logger Recall Duet Coin Test`

Instructions for a Claude session. You guide one Claude Coin measurement and record it. Read only this file (and the files it names). Keep replies short: every reply in this chat uses the same weekly limit being measured.

## Weekly rule (Joey, 2026-12-12)
The coin test MUST be completed **once per week**, on **Monday** (ET). A scheduled task runs it every Monday in driven mode (see the end of this file) and sends a phone reminder. If Monday's run fails or is skipped, redo it the same week; the site's Claude Coin tab shows `due this week` / `N weeks missed` until a row for the week is in coin.csv. One row per week; a second same-week batch only replaces a refused one.

## What is measured
A **Claude Coin** = one fixed standard action on **Claude Pro, Opus 5.5**. Its value = the share of the **weekly** limit it uses. `coin_pct` = weekly % per coin; `coins_per_week` = 100 / coin_pct. Repeated over weeks, it shows whether a Pro week still buys the same amount of work.

Weekly usage reads in 0.1% steps and one action is only a small part of a week, so a measurement is a **batch of identical actions**, divided by their number. Budget: about **10% of one 5-hour window** per batch (the standing limit for planned tests), which is roughly 1.5–2% of a week, so one batch is good to about ±5–7%. Batches on later days tighten the average.

## The standard action (coin-v1) — never change it; a new action is a new version (coin-v2) with its own row label
- A **new chat** on claude.ai, model **Opus 5.5** (same effort setting every time; the logger records it), no project, no files, no web search, nothing else running.
- Paste exactly this prompt and send:

```
Coin test v1. Use no tools and make no artifacts. Write the whole numbers from 1 to 400 in English words, one per line, with nothing else before or after.
```

## Steps (give the user these, one short block, then WAIT until they come back; send nothing while they run it)
1. **Nothing else uses Claude** during the batch: close other Claude tabs, apps and phones, and don't use this chat until the end.
2. Usage box → **tags** → enter `coin=<run>` where `<run>` is today as `rYYYYMMDD` (add `b` for a second batch the same day: `r20261213b`).
3. **Probe:** do the standard action once. When it finishes, note the box's `last:` cost (5-hour %), call it `c`. Repeats `N = round(10 / c)`, at least 3, at most 15 (the probe counts as #1).
4. Do the standard action `N − 1` more times, each in a **new chat**, one after another (wait for each reply to finish).
5. Wait one minute. Usage box → **tags** → clear the field (empty). Click **CSV** and **weekly CSV**.
6. Rename every coin chat to `delete`.
7. Come back to this chat and attach both CSVs.

## When the CSVs arrive
1. Each file into its own temp folder; `node logger/import.js <file>` for each (stop if it refuses).
2. `node coin/record.js <run>` and quote its output. It refuses if a coin row was cut short, crossed a 5-hour reset, saw other usage, wasn't a new chat, or the model changed. Then say what went wrong in one line and that the batch must be redone.
3. `node logger/score.js` then `node browser-calibration/batches.js` (fetch full history first: `git fetch --depth=1000 origin claude/project-thread-w7kn1k`).
4. Commit and push to `claude/project-thread-w7kn1k` and `main` (permission granted by the owner), with a changelog line in `handoff.md`. The site's Claude Coin tab shows the new value on its own.

## Driven mode (Claude in Chrome does the batch; the Monday scheduled task uses this)
- Readings: `claude.ai/api/organizations/<uuid>/usage` → `five_hour.utilization_precise` (5h) and `seven_day.utilization_precise` (weekly; the Usage box `W x%` shows the same). Never commit the uuid.
- Check the model picker says Opus 5.5 (usual effort) before the first action.
- Each Chrome batch = reading → `claude.ai/new` → click the box (≈720,358) → type the prompt → Enter → ~35 s of waits → `find` "Claude finished the response" → `find` "four hundred" (the reply's last line; **reply_ok = 1 if found, 0 if not**) → wait 4 s → reading. 2 actions per batch (a batch times out at ~2.5 min).
- Log EVERY reading gap in order to `coin/runs.csv`: `run,seq,kind,h_before,h_after,w_before,w_after,reply_ok`, kind `action` for a coin action and `gap` for the driver's step between batches. Readings must chain (each row's before = the previous row's after).
- Replace each reply_ok = 0 action with an extra action so 15 good ones are logged. Then `node coin/driven.js <run>` checks the chain, gives the coins their 5h share of the weekly rise over the span (first action's before → last action's after), and writes coin.csv with `err_pct` (1 SD: action spread, 0.1 weekly step, 3% for the driver-ratio assumption).
- Rename the coin chats `delete` from the sidebar (⋯ → R) after the last reading, never any other chat.

## Accuracy and baseline
First coin (r20261212c): 1021 coins/week ±7.8% (1 SD), ≈ ±15% at 95%. The biggest term is the spread between actions (three cost 0.3 vs 0.6–0.7; the replies weren't checked for "four hundred" then). The **baseline is the average of the first 4 weekly measurements**, not the first one alone; the site shows the latest vs that baseline once 4 exist. Treat a week-on-week change as real only if it's bigger than about 2 × the combined err_pct of the two weeks.

**Mint vs Dynamic (Joey 2026-12-13):** the **mint coin** is that 4-week baseline, fixed for good once the 4th run is in; tasks are sized in mint coins, so a task's size never drifts. The **dynamic coin** is the latest run (plus a 4-week rolling mean on the site) and says what a coin costs out of this week's limit. Dynamic ÷ mint (in coins per week) = the share of the mint week's work this week holds: a coin costing 50% more → 1/1.5 ≈ 67% of the work, not half. A change counts only past ~2 × the combined error (mint error = √Σerr²/4). A new plan, model or action version (`action` column) starts a new coin with its own mint; the site keys on plan + model + action.
