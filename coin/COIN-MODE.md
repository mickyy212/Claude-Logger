# Claude Coin mode — a cost estimate in coins before every prompt

**On:** `Claude Coin enable` (in any chat that has this repo added or referenced). **Off:** `Claude Coin disable`.
Asked for by Joey, 2026-12-12 15:39.

## What Joey sees (v2, Joey 2026-12-12 15:55: minimal overhead)
Every reply starts with one short line, and Claude goes straight on unless the task is **big**:

```
~0.5 coins (0.29%)                                  ← small: Claude just does it, same turn
Estimate 9.5 coins (5.6% of 5-hour limit) · range 7–14 · multi-file build, ~15 tools

Continue? yes / no                                   ← big: Claude stops and waits for a typed yes
```

- **Big = estimate of 5% of the 5-hour limit or more ≈ 8.4 coins** (Joey, 2026-12-12 15:56; was 2 coins): long
  multi-file builds, big research runs, films with many renders. Most everyday work, pages, docs and repo tasks
  included, is under it and just runs with the one-line estimate. Also stop whenever the top of the range passes 10% (≈17 coins), as always.
- **Coins** = Claude Coins: 1 coin = the 5-hour cost of one coin-v1 action (coin/TEST.md), **0.59% of the 5-hour
  limit** as of 2026-12-12 (15 actions, 1 run). `coin/estimate.js` recomputes it from coin/runs.csv.
- **Brackets** = the same estimate as a % of the **5-hour limit** (not the weekly limit).
- **Yes** → do the task. **No** → don't; ask what to change (often a cheaper way, e.g. no web search).
- **The Usage box (logger v0.6.0+) shows coins too**: `est` before/at send, `live` while the reply runs, `last:`
  after. That works in every chat, repo or not, at zero usage; Claude's line adds what only Claude knows: its plan.

## How Claude does it (keep it cheap: the estimate must cost far less than the task)
1. **At `Claude Coin enable`:** run `node coin/estimate.js --table` once (clone the repo first if it isn't in the
   session; if there is no shell, read the table in "Fallback table" below). Reply with only:
   `Claude Coin on · 1 coin = X% of the 5-hour limit · type "Claude Coin disable" to stop.`
2. **For each later prompt:** no tool call for the estimate. Pick the row from the table that matches **what you
   will actually do**, not the prompt's words: you know your plan, and tool steps decide the cost (Maude's review).
   - Will answer from what you know, no tools → `followup` in an ongoing chat, `short` as the first message.
   - Will search the web (weather, news, prices, anything current) → `web`.
   - Will open/read repo files → `repo_open` / `read`. Code reply → `code`.
   - Will make a page, doc, deck or other artifact → `artifact` / `build`. A film → `motion`.
   - Several tool steps planned → use the live rows (`2+ / 3+ / 4+ / 8+ steps`) by planned step count, and take the
     higher of that and the kind row.
   - Chat longer than ~40k tokens → add 0.7 coin per 100k tokens above 40k.
   Under 5% (≈8.4 coins): write only `~N coins (x%)` as the first line and carry on in the same reply.
   5% or more: write the full `Estimate …` line, rounding coins to 0.1 and % to 2 decimals, range in coins.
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
