# Duet

Goal of this repo: measure Claude usage per action, and predict a task's cost (% of the 5-hour limit) and time before it runs.

## Rule
- Ask the user before pushing anything to GitHub.

## Commands the user can type
- `Recall Duet Script Logger Install`: follow `logger/INSTALL.md`.
- `Recall Duet Coin Test`: follow `coin/TEST.md`.
- `enable coin mode` / `disable coin mode`: `coin/COIN-MODE.md`. Off unless enabled.
- `start <piece>`, `mid`, `done <piece> [model]`: `browser-calibration/WORKFLOW.md`.

## Where things are
- `handoff.md`: current state and next steps. `TAKEOVER.md`: what the project is. `meter/README.md`: prediction method.
- Branches: `claude/project-thread-w7kn1k` (default) and `main` hold the same content.
- On Joey's PC the live dashboard runs from `%USERPROFILE%\duet-meter` (`http://127.0.0.1:3457`); `meter/` is the published copy.
- `index.html` loads `logger/usage-model.js` with a `?v=` number; browsers cache the old file until that number changes.
