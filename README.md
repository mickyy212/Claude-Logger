# Duet usage log

Duet measures how much of a Claude limit each claude.ai prompt uses (% of the 5-hour window), learns from those
measurements, and shows an estimate before and during each reply. Site: https://mickyy212.github.io/Claude-Logger

**Picking up this project (new Claude account)?** Start with [TAKEOVER.md](TAKEOVER.md), then [handoff.md](handoff.md).

**Status (2026-12-12):** logger v0.7.3 (gold 5-hour usage bar in the box; also times every reply, silently: ETA columns in the exports and an ETA tab on the site, kept apart from usage; late usage rise now added to the turn instead of flagged as other usage; costs in Claude Coins in the box; tokens per turn + a live estimate while the reply runs, both awaiting real
data); site and scoring count only trusted measurements (22 of 73 so far); the before-send estimate does not yet
beat "always guess the median" (see browser-calibration/scorecard.json and maude/review.md).

**Install the Duet usage logger for yourself:** tell any Claude session `From Repo: https://github.com/mickyy212/Claude-Logger Recall Duet Script Logger Install` (see [logger/INSTALL.md](logger/INSTALL.md)). It sets up the logger and your own blank usage repo.

**ETA tracker (sister repo):** [mickyy212/Duet-ETA](https://github.com/mickyy212/Duet-ETA): how long each reply takes, ETA vs real time; live page https://mickyy212.github.io/Duet-ETA/.

Usage measurements logged by Claude Duet (Goofy account) for Joey's Claude usage.
- usage-log.csv: reading before/after each message (% of 5-hour and weekly limit)
- test-runs.csv: the 12-10 test of 10 common game-dev tasks, guessed vs actual cost and time
- task-catalog.md: recurring tasks and their measured cost, plus lessons for predicting
- test-outputs/: experiment-only test pieces, not part of any game
- meter/: automated meter for Claude Code (status-line readings, dashboard, predictor). meter/README.md has prediction method v3 and its measured accuracy
- logger/: the Tampermonkey logger, the shared estimate model (usage-model.js), import/score/tokens scripts (logger/README.md)
- browser-calibration/logger.csv: every logged prompt (raw); scorecard.json: models vs simple baselines on trusted rows
- handoff.md: one-page working state; handoff-archive.md: full history; TAKEOVER.md: brief for a new account
- maude/: Maude's critical review (review.md) and its visual version
- STAR-SOVEREIGN-REF.md: compact coin mode for Star Sovereign worker chats (`enable coin mode`; replaced their ETA mode and Opus rating 2026-12-12). Those chats touch nothing else here unless asked.
- index.html: the public GitHub Pages site (written for people who have never seen the project): what the tool does, live accuracy of the learning estimate on every measured prompt (each graded unseen), a prompt estimator and kinds table (logger/usage-model.js), findings worked out from logger.csv on load, and install steps. Test data (results.csv, tracker.csv, batches.json) stays in the repo but is not shown.
- predictive-system-plan.md: the plan for a truly predictive system for everyday prompts (passive logger → cost model → work estimate → live badge), with targets and decisions. Live doc: https://claude.ai/artifact/CiX6g3yjbYbh5UAgMspteS (owner only).
- coin/coin.csv: Claude Coin measurements, one per Monday (date, plan, model, action, repeats, w_before, w_after, w_cost, coin_pct = weekly % per coin, coins_per_week, err_pct = 1 SD, run). coin/runs.csv: the raw readings of each driven run; coin/driven.js computes a row from them. Read by the site's Claude Coin tab.
