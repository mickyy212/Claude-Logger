# Duet usage project: a critical review

Dec 12, 2026 · by Maude · visual version: [index.html](index.html)

## Bottom line

Duet has found the right cause of Claude usage costs, but its test setup can't yet show whether its predictions work. The data shows that **the number of steps in a reply decides almost all of its cost** (correlation 0.96 across 51 logged turns). The step count is only known after the reply ends, and the project hasn't yet solved predicting it from the prompt.

Three problems hide this gap today:

- **The meter is too coarse.** Usage reads in 0.1-point steps, and the typical turn costs 0.2 points. Rounding alone can make that reading 50% off.
- **The scoring is too easy to pass.** The newest model is "in range" 72% of the time, but its range runs from 0 to 1.4 points, 6 times the typical cost. A fixed guess of "0 to 0.45" scores 66% with no model at all.
- **The data is narrow.** All 73 logged turns come from one person, one model and one day, recorded by 9 different logger versions. Most of the turns are chats about building Duet itself.

The fix is not more rules or more versions. Freeze the tools, measure tokens instead of percent, and score against simple baselines on chats the model has never seen. Then put the effort into the 1 turn in 3 that uses many tools, because that third uses 83% of the usage.

## What Duet is trying to solve

Duet wants to tell Joey, before he sends a prompt, how much of his Claude limit it will use and how long it will take. The stated target: 8 in 10 everyday prompts within ±0.15 points or ±25% of the real cost, with a range that holds 8 in 10 times.

Behind that are three practical questions:

1. **Budgeting.** Will this job fit in what's left of my 5-hour window or my week?
2. **Habits.** Which ways of working waste usage? Examples: long chats, many small turns, tool-heavy replies.
3. **Value over time.** Does a Claude Pro week still buy the same amount of work? The weekly "Claude Coin" test is meant to answer this.

The sister repo, Duet-ETA, asks the same thing about reply time. This review covers the usage repo (mickyy212/Duet-) as it stood on 12 December 2026.

## How Duet goes about it

Duet runs a loop: measure usage, fit a cost model, predict before each prompt, and score the result.

*[Chart: Duet's method · 4 stages and the refit loop, from the repo's plans and code. See the visual version, [index.html](index.html).]*

Measuring started with hand-run batches, such as 20 one-sentence answers in a row, read before and after. It moved to a free browser script that logs every turn. The model guesses a reply type from keywords in the prompt and gives that type's average cost. For Claude Code there is also a token formula: steps × (0.1 × chat size + new tokens per step). Results go to a public GitHub site, and a scheduled test runs the coin every Monday.

## What works

Several of Duet's choices are sound, and a stronger design should keep them.

| Strength | Why it matters | Evidence in the repo |
| --- | --- | --- |
| The cost model has the right shape | A reply's cost is its steps, and each step re-reads the chat. This matches how the service bills tokens. | Claude Code meter: within ±11% when the step count is known (33 turns) |
| Measuring moved to a free, passive logger | Earlier, Claude took the readings itself, and each reading cost about 0.1–0.2 points. The browser script measures every turn at zero cost. | logger/duet-logger.user.js, 73 rows so far |
| The project admits in-sample scores mean nothing | The plan says outright that the 87/87 backtest is "tuned on the same rows you score". Only predictions made before sending count. | predictive-system-plan.md, "Proving it works" |
| Grouping actions beats a coarse meter | Ten identical actions read together, then divided by ten, give a figure finer than the meter's 0.1 step. | Tests 12–16, the 20-unit calibration pieces, the 15-action coin batch |
| Privacy is handled carefully | Prompt text stays in the browser. The import script refuses any free text before a push. | logger/import.js |
| The coin test has a fixed protocol | One exact prompt, a version label, error bars, and a baseline averaged over 4 weeks | coin/TEST.md |

The project also learns fast. It found and fixed many logger bugs in hours, such as dropped sends, turns cut short and attachment-only messages.

## What might not work

The biggest unknown, how much work a reply will do, is only settled after the prompt is sent. The current tests can't see whether the predictor handles it.

### The cost is the step count, which isn't known in advance

*[Chart: browser-calibration/logger.csv · 41 turns read from conversation data, not cut short · 12 Dec 2026. See the visual version, [index.html](index.html).]*

When the step count is known after the fact, a straight line gets within 0.13 points on average. Guessing the median every time is off by 0.30. Chat size, between 38k and 140k tokens, showed almost no link to cost by itself (correlation −0.08). So the real task is predicting steps from the prompt. The keyword types tried so far were wrong by 2–5× when they misread a prompt, for example reading a question *about* an animation as a request to build one.

### A few turns hold most of the usage

*[Chart: browser-calibration/logger.csv · same 41 turns, split at 5 steps. See the visual version, [index.html](index.html).]*

The top 5 of 72 logged turns used 41% of all logged usage. But the 8-in-10 target counts every turn equally. A model could reach it by getting one-line replies right and missing every expensive job, which are the turns budgeting actually needs.

### The scoring rewards wide ranges

*[Chart: browser-calibration/logger-scored.csv · 53 scored turns · fixed-guess row worked out for this review. See the visual version, [index.html](index.html).]*

The meter also limits what can be checked. It reads in 0.1-point steps, the scoring allows ±0.05, and the typical turn costs 0.2. At that size, a ±25% target is finer than the meter can read.

### The data can't support conclusions yet

- **73 rows, all from 12 December**, from 7 chats, one person and one model setting.
- **9 logger versions** in those 73 rows. Each fix changes what a row means, so rows from different versions don't compare cleanly.
- **38 rows were patched or partial:** 20 were cut short by a quick next message, and 18 had their reset flag repaired afterwards.
- **Most turns are about Duet itself** (logger fixes, imports, the site), not the everyday prompts the target is about.
- **Key rates rest on one stretch.** The "1 weekly point ≈ 6.1 five-hour points" figure comes from a single 1 hour 40 minute stretch on one day.

### The ground keeps moving

The usage endpoint is internal to claude.ai and not a published API. A claude.ai interface change already stopped the logger once (12 December, 02:34). Model updates, cache rules and the size of the built-in instructions (about 38k tokens at the start of every chat) can all shift costs without warning. Meanwhile the instructions to Claude keep growing: 10 standing rules, each with its own exceptions. Some add their own cost, such as Tracker mode's two readings per turn.

## The Claude Coin index

The coin is a good idea, but one action measured once can't yet show whether a Pro week buys less work. The first value is 1,021 coins per week, ±7.8%. A coin is one fixed prompt: write the numbers 1 to 400 in words, in a fresh Opus 5.5 chat.

*[Chart: coin/runs.csv · 15 coin actions, 12 Dec 2026. See the visual version, [index.html](index.html).]*

What could mislead it:

- **The action doesn't behave the same each time.** The three 0.3 readings are less than half the others. If some replies came out short, every coin value is off. The protocol now checks the last line, which helps but doesn't explain the gap.
- **It measures one kind of work.** The coin is mostly writing output in an empty chat. Everyday use is long chats and tool calls, which are priced differently. A limit change that hits tools or long chats would not show up.
- **The product can move it, not only the plan.** Every new chat starts with about 38k tokens of built-in instructions. If that grows, the coin "gets more expensive" even though the plan hasn't changed.
- **Small changes are invisible.** At ±7.8% per week, a change has to be bigger than about 22% before it's clearly real. Weekly usage also reads in 0.1 steps, and the 15 actions only moved it 1.8 points.

How to make it trustworthy:

1. **Use a basket, like a price index.** Keep coin-v1 and add two actions: one tool-using task (read a fixed public repo file and summarise it) and one turn late in a long chat.
2. **Log each reply's size.** Record the output length of every action, and drop replies outside a narrow band, so a short reply can't pass as a cheap one.
3. **Run two batches a week at different times** and report the median.
4. **Log each week's starting chat size and the 5-hour-to-weekly rate**, so product changes can be told apart from plan changes.

## How to substantially improve the design

Eight changes, in order of payoff. The first three cost almost nothing and fix most of the measurement problems.

1. **Measure tokens, not percent.** The logger already reads the whole conversation, including tool calls and their output. From that it can count each turn's weighted tokens: steps × (0.1 × chat size + new input) + 5 × output. This proxy already tracks the logged cost closely (correlation 0.95). Use the 0.1-point usage reading only to set the tokens-to-percent rate, from large batches. Every row then has a fine-grained cost, with no rounding error.
2. **Score against baselines, and score the width.** Report every model next to two simple guesses: "always the median" and "same as the last turn in this chat". Use a score that charges for wide ranges, such as an interval score or the average width next to coverage. A range of 0 to 1.4 should lose to 0.1 to 0.3 when both hit.
3. **Freeze the tools for each round of data.** Lock the logger version and the model for a 2-week window. Fix bugs between windows, not during them. Tag each row "meta" (about Duet) or "everyday", and score only the everyday rows.
4. **Split the prediction in two.** Stage A asks: will this turn use tools, and roughly how many steps? Stage B uses the cost formula, which is already accurate once steps are known. Judge Stage A on its own. It holds nearly all of the error, so it is where the work should go.
5. **Focus on the costly third.** Turns with 5 or more steps were 14 of 41 clean rows but 83% of the usage. A model that is roughly right on these and lazy on one-line replies is worth more than the reverse. Report accuracy in usage points weighted by cost, not only as a share of turns.
6. **Hold out whole chats.** Leave-one-out on single rows lets a model learn from other turns of the same chat. Hold out whole chats, or whole days, and train only on earlier ones.
7. **Add the signals that matter before sending.** Examples: whether the prompt names a repo, file or URL; attachments; whether the last turn used tools; minutes since the last message (cache state); and the model and effort setting. Nearest-prompt matching on Joey's local prompt text, which the plan already proposes, is the strongest of these once there are a few hundred rows.
8. **Cut what the project spends on itself.** The handoff file is 96 KB, roughly 24,000 tokens, and every session reads it first. The calibration runs alone used about 93 points, almost a whole 5-hour window. Keep a one-page state file and archive the rest. Now that the logger exists, retire Tracker mode. Set a weekly cap on measurement usage and report it on the site.

## A 4-week plan and scorecard

In four weeks of disciplined collection, Duet can find out whether prediction works, at a measuring cost of a few points a week.

*[Chart: Proposed plan · 4 phases, 3 gates. See the visual version, [index.html](index.html).]*

The scorecard to publish on the site each week:

| Measure | Target | Today |
| --- | --- | --- |
| Everyday turns within ±0.15 points or ±25%, on chats the model hasn't seen | 80% | Not measured on unseen chats |
| Real cost inside the stated range | 75–85% | 72%, with a 0 to 1.4 range |
| Average range width, light turns | Under 0.5 points | 1.25 points |
| Usage points missed, as a share of total usage | Under 30% | Not measured |
| Beats "always the median" and "same as last turn" | Yes, on both | Not reported |
| Usage spent on measuring | Under 3 points a week | About 93 points on calibration runs so far |

If the model can't beat the two baselines after week 4, that is also a useful answer. A simple badge that says "light turn, about 0.1" or "tool turn, likely 0.5 to 3" may give Joey most of the value with far less upkeep.
