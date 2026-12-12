# Claude Coin mode — a cost estimate in coins before every prompt

**On:** `enable coin mode` (or `Claude Coin enable`), in any chat, this repo referenced or not; one switch covers coins and ETA. **Off:** `disable coin mode` / `Claude Coin disable`.
It replaces Star Sovereign's old Opus 1–5 rating and ETA mode (Joey, 2026-12-12 16:35); the compact copy for other repos is STAR-SOVEREIGN-REF.md.
Asked for by Joey, 2026-12-12 15:39.

## What Joey sees (v3, Joey 2026-12-12 16:30: nothing in chat unless big)
Normal replies carry **no coin line at all**: the logger's Usage box shows the coins (est, live, last turn) and a gold
5-hour usage bar, so the chat stays clean. Only a **big** task gets a line, and Claude stops for a typed yes:

```
Estimate 9.5 coins (5.6% of 5-hour limit) · range 7–14 · multi-file build, ~15 tools

Continue? yes / no
```

- **Big = estimate of 5% of the 5-hour limit or more ≈ 8.4 coins** (Joey, 2026-12-12 15:56), or the top of the range
  over **10% of the 5-hour limit** (≈17 coins; say that plainly too). Both thresholds are % of the **5-hour** limit, not weekly.
- **Coins** = Claude Coins: 1 coin = the 5-hour cost of one coin-v1 action (coin/TEST.md), **0.59% of the 5-hour
  limit** as of 2026-12-12 (15 actions, 1 run). `coin/estimate.js` recomputes it from coin/runs.csv.
- **Yes** → do the task. **No** → don't; ask what to change (often a cheaper way, e.g. no web search).
- v2 (15:55–16:30) put `~N coins (x%)` on every reply; dropped because the box already shows it.
- **Long tasks get an ETA the same way** (Joey, 2026-12-12 16:32): only when Claude expects the work to take **5 minutes
  or more**, add a line `ETA ~N min (range a–b min)` and stop for `Continue? yes / no`. Under 5 minutes: nothing about
  time. **30 minutes or more** (estimate or range top, Joey 16:32) → also a plain warning line before the question,
  `⚠ Long task: about N min, consider splitting it`, the time twin of the 10% usage warning. Write it exactly as `ETA ~N min`: the logger reads that from the reply into `eta_stated_s`, so Claude's own ETAs
  get scored (eta/score.js, "Claude's own stated ETA"). Base it on planned tool steps (eta/eta-model.js STEP_PRIORS:
  8+ steps typically ~1.5 min, 80th pct ~4.3 min; add ~30–60 s per extra long step such as a build, render or push).
  Both big lines together look like:

  ```
  Estimate 9.5 coins (5.6% of 5-hour limit) · range 7–14 · multi-file build, ~15 tools
  ETA ~8 min (range 5–14 min)

  Continue? yes / no
  ```

## How Claude does it (keep it cheap: the estimate must cost far less than the task)
1. **At enable:** no tool call, no file read (minimal overhead, Joey 16:35). Use the Fallback table below for the
   coin sizes. Reply with only:
   `Coin mode on · 1 coin ≈ 0.59% of the 5-hour limit · estimates only for big (5%+) or long (5+ min) tasks · "disable coin mode" to stop.`
2. **For each later prompt:** no tool call for the estimate. Pick the row from the table that matches **what you
   will actually do**, not the prompt's words: you know your plan, and tool steps decide the cost (Maude's review).
   - Will answer from what you know, no tools → `followup` in an ongoing chat, `short` as the first message.
   - Will search the web (weather, news, prices, anything current) → `web`.
   - Will open/read repo files → `repo_open` / `read`. Code reply → `code`.
   - Will make a page, doc, deck or other artifact → `artifact` / `build`. A film → `motion`.
   - Several tool steps planned → use the live rows (`2+ / 3+ / 4+ / 8+ steps`) by planned step count, and take the
     higher of that and the kind row.
   - Chat longer than ~40k tokens → add 0.7 coin per 100k tokens above 40k.
   Under 5% of the 5-hour limit (≈8.4 coins) and range top under 10%: **write nothing about coins**, just do the task.
   5% or more (or range top over 10%): write the full `Estimate …` line, rounding coins to 0.1 and % to 2 decimals, range in coins.
3. **Menu (big tasks only): typed, never AskUserQuestion** (Joey, 2026-12-12 15:49). End the reply with
   `Continue? yes / no` on its own line and stop; do the task in the next turn after Joey types yes. A menu ends the logged turn at the menu, so
   the work after "yes" got no logger row (export 15:47: animation estimated 7.2 coins, really ~3.9, unseen). Typed
   replies give the estimate turn and the work turn their own rows. The extra turn costs ~0.2–0.5 coins.
4. Range top over **10% of the 5-hour limit** (≈17 coins) → also say so plainly (standing warn-and-wait rule).
5. Exports: process them in one go (fewest tool calls) every 2–3 days or ~50 prompts; the box reminds Joey.
6. Skip the estimate for: the yes/no answer itself, `Claude Coin disable`, and one-word acknowledgements.
7. The mode lasts for the chat. It's not remembered in other chats; for "Closing Now", note in the next-chat prompt
   if Joey wants it on again.

## How good is it (say so if asked)
- Before-send estimates still **don't beat "always guess the median"** on held-out chats (scorecard.json). Picking
  the row from Claude's own plan should do better than keyword matching, but that is untested: compare the estimate
  with the logger's `last:` in the Usage box now and then.
- The coin-to-% rate rests on one coin run (±7.8%). The live rows come from 41 logged turns.
- Rows marked `own turns: 0` are still the 2026-12-11 calibration priors.
- First check (2026-12-12): a 10-s video made with code (not the Motion type) cost ~2.3% = 3.9 coins against the
  `motion` row's 7.2. Code-drawn videos may sit nearer `build` + a few tool steps (~2–4 coins).
- Grading: the estimate turn's row has the reply text with the estimate; the next row (after "yes") is the real cost.

## Fallback table (2026-12-12 15:45 ET; 1 coin = 0.593% of 5h; rerun `--table` for current numbers)
| Row | What | Coins (range) | % of 5h (range) |
| --- | --- | --- | --- |
| followup | Reply in an ongoing chat | 0.5 (0.2–2.3) | 0.29 (0.10–1.39) |
| short | Question in a new chat | 0.8 (0.6–1.1) | 0.50 (0.35–0.65) |
| repo_open | Opening a code project | 1.4 (1.1–1.9) | 0.81 (0.65–1.10) |
| read | Reading a code project | 1.6 (0.8–2.4) | 0.93 (0.47–1.42) |
| recall | Bringing back earlier work | 1.5 (1.1–2.1) | 0.87 (0.65–1.25) |
| web | Web search | 1.1 (0.7–1.4) | 0.68 (0.40–0.83) |
| code | Code | 0.9 (0.5–1.1) | 0.54 (0.30–0.66) |
| artifact | Web page or document | 2.3 (1.7–3.3) | 1.38 (0.99–1.95) |
| build | Making something | 1.9 (1.1–2.6) | 1.13 (0.65–1.53) |
| motion | Animation or video | 7.2 (5.3–10.4) | 4.27 (3.15–6.15) |
| no tool call | light reply | 0.2 (0.1–0.4) | 0.10 (0.05–0.26) |
| 2+ steps | tool turn | 1.6 (0.5–3.3) | 0.92 (0.31–1.96) |
| 3+ steps | | 2.1 (1.1–3.9) | 1.26 (0.67–2.34) |
| 4+ steps | | 2.4 (1.4–4.4) | 1.40 (0.84–2.60) |
| 8+ steps | | 4.2 (2.4–6.0) | 2.48 (1.40–3.55) |

## Example
> Joey: Show me the weather in New Zealand's capital
> Claude: Estimate 1.1 coins (0.68% of 5-hour limit) · range 0.7–1.4 · web search
> Continue? yes / no
> Joey: yes
> Claude: (does the search)

(The keywords alone would file this under "recall", 1.5 coins; Claude knows it will do a web search, so it uses `web`.)
