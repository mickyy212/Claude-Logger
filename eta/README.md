# ETA (reply time): part of the logger, kept apart from usage and coins

ETA used to be its own repo and userscript (Duet-ETA, `legacy/`). Since **logger v0.7.0** (2026-12-12) the usage
logger times every reply too. This is **silent**: the Usage box shows nothing about time. The numbers appear only in
the exports, and only in their own columns:

- **Turn CSV** (`duet-logger-*.csv` → `browser-calibration/logger.csv`): the last 18 columns, all named `eta_*`.
- **Weekly CSV** (`duet-weekly-*.csv` → `browser-calibration/logger-weekly.csv`): the last 4 columns, `eta_*`.
- **Site**: its own tab, `#eta` ("ETA · reply time"). Usage and coin numbers never include ETA rows, and ETA numbers
  never include usage.

## Turn columns
| Column | Meaning |
| --- | --- |
| `eta_mv` | ETA model version (eta-model.js `MODEL_V`), frozen per row |
| `eta_kind` | prompt kind from fixed keywords: film, build, web, repo, code, files, long, short |
| `eta_s`, `eta_lo`, `eta_hi` | the ETA and its 20–80% range at send, seconds (never shown) |
| `eta_n` | how many of this browser's own clean timings of that kind fed it |
| `eta_first_s` | send → reply starts streaming |
| `eta_secs` | **send → reply stops streaming** (the real reply time) |
| `eta_steps` | tool calls + 1 |
| `eta_live_s`, `eta_live`, `eta_live_lo`, `eta_live_hi` | the ETA redone when the first tool call showed: when (s into the reply) and what |
| `eta_stated_s` | an ETA Claude wrote in its reply ("ETA ~3 min"), seconds; only the number is kept |
| `eta_in_range`, `eta_err_s` | real time inside the range? real − ETA, seconds (clean timings only) |
| `eta_ok` | 1 = a clean timing, used by the model and the score |
| `eta_flags` | why not clean: `cut=1` (another send before it ended), `hidden=1` (tab hidden: timers throttle), `nostream=1` (streaming never seen), `cap=1` (30-min cap) |

Weekly: `eta_turns` (replies behind this weekly tick), `eta_ok_n` (clean ones), `eta_secs` (their total reply
time), `eta_in_n` (inside the ETA range).

## Lessons from usage tracking, applied here
1. **Measure the real end.** The usage logger's `secs` runs on through a 3 s quiet wait; `eta_secs` stops at the
   last moment the reply was streaming. (Usage lesson: the 5h figure lags, so a late reading belongs to the turn,
   v0.6.3.)
2. **Flag, don't delete.** Cut, hidden-tab, no-stream and capped timings are kept with `eta_ok=0` and a reason,
   like `other_usage`/`part=1` for cost. Only `eta_ok=1` rows feed the model and the score.
3. **Tool steps decide time as well as cost**, and they aren't known before send. So, as with the live cost
   estimate, the ETA is redone at the first tool call from the step band (`STEP_PRIORS`, fit on 125 logged turns:
   1 step ~7 s, 2 ~15 s, 3 ~28 s, 4+ ~41 s, 8+ ~86 s).
4. **Priors from real data.** v2 priors come from the logger's own 125 clean turns, not guesses (where a kind had
   10+ turns); the others keep the v1 guesses and say so.
5. **Honest scoring.** `node eta/score.js` grades only clean rows, re-runs the ETA leave-one-chat-out, and puts
   it next to baselines (always the median of other chats; priors only), plus the live ETA and Claude's stated ETA.
   Interval score on a log scale, lower is better. Writes `browser-calibration/eta-scorecard.json` (site ETA tab).
6. **Version per row, no text.** `eta_mv` is stored on every row; the export holds numbers and fixed keywords
   only (logger/import.js refuses anything else).
7. **Zero usage, no UI cost.** No Claude steps, nothing in the box, same export buttons.

Known limit (same as usage): when a send waits behind a turn still being logged, its stream can be missed; that
row gets `nostream=1` instead of a wrong time.

## Files
- `eta-model.js`: kinds, priors, step priors, predict, live, scoring. Copied into the logger by `node logger/sync.js`
  (ETA-MODEL-START/END block). Change the model here, bump `MODEL_V`, then sync.
- `score.js`: the ETA scorecard.
- `legacy/`: the old standalone Duet-ETA tracker, installer, page and tools, kept for reference. Not maintained;
  don't install the old tracker next to the logger (it would show a second box).
