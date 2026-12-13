# Star Sovereign ref — coin mode (light add-on)

**Read ONLY this file**, and only if a Star Sovereign worker chat (Claude: Goofy, Claude: Alex) needs the detail.
The rule below is already copied into Star Sovereign's own files, so normally nothing here needs opening.

**Since 2026-12-12 16:35 (Joey):** the old ETA mode, the Opus need rating (1–5) and the Opus-vs-Sonnet rules are
**retired**. `eta-estimates.csv` gets no new rows. Tracker mode was retired earlier. Coin mode replaces them all.

## Coin mode (`enable coin mode` / `disable coin mode`; **on by default in Star Sovereign** since Joey 12-12 23:15)
One switch covers usage (coins) and time (ETA). Overhead is zero: no tool calls, no file reads, no logging, no pushes
to the logger repo. The **Claude Logger** browser add-on (Tampermonkey, github.com/mickyy212/Claude-Logger) measures every
reply's cost and time at no usage and shows it in its own box.

- **Normal work: say nothing about cost or time.**
- **Big: expected 5%+ of the 5-hour limit** (≈8.4 coins; 1 coin ≈ 0.59% of the 5-hour limit) → one line
  `Estimate N coins (x% of 5-hour limit) · range a–b`, then `Continue? yes / no` as typed text (never a menu tool), and wait.
- **Long: expected 5+ minutes** → `ETA ~N min (range a–b min)` and the same typed yes/no (one question if both apply).
- **Warnings:** range top over 10% of the 5-hour limit, or 30+ minutes → add a plain warning line (`⚠ …`).
- **Rough coin sizes** (from the logger's data): chat reply 0.5 · web search 1 · reading repo files 1.5 · page, doc or
  artifact 2 · 4+ tool steps 2.5 · 8+ tool steps 4 · animation or video 6. Long chats cost more per step (+0.7 coin per
  100k tokens of chat above 40k). **Time:** 8+ tool steps typically ~1.5 min, up to ~4–5 min; builds, renders and pushes add more.
- The rough sizes above are copied into Star Sovereign's coin mode paragraph (all 4 branches). Keep them in step:
  the usage repo refreshes them there, with Joey's OK, when an export shifts a size by 20%+.
- Don't mention coin mode otherwise, and don't skip work to save coins unless Joey says so.

## Push rules
- Coin mode pushes nothing anywhere.
- **Star Sovereign work still needs Joey's express permission every time**: its code, assets, docs, repos, anything.
- Every other repo needs express permission each time too.

## Open question (for the usage repo, not for workers)
Opus vs Sonnet cost per task is **to be tested** in the logger repo (handoff.md NEXT). Until then, no model-choice rule.
