# Duet ETA — instructions for Claude sessions

Goal: predict how long a claude.ai reply takes (seconds), before it is sent, within a small margin; log the real time.

## `Recall Duet ETA Install`
Follow `INSTALL.md` only.

## "import my ETA export" (or a duet-eta-*.csv is attached)
1. Copy the file into its own temp folder, then `node tools/import.js <file>`. If it refuses, stop and say why.
2. `node tools/fit.js` and quote its first line.
3. Commit `data/` and push to `main`. Ask before pushing unless the user said "permission granted" (then don't ask again, also in later sessions).

## "my page link" / "where's my page"
The page is `https://<owner>.github.io/<repo>/` (owner and repo from `git remote get-url origin`). Check it loads. If it 404s: GitHub Pages is off (turn it on: Settings → Pages → Deploy from a branch → `main` / root; free only for public repos), or it's still building (first build takes about a minute). Give the link in your reply.

## Changing the model
Edit `eta-model.js` only, bump `MODEL_V`, run `node tools/sync.js` (copies it into the userscript), bump `@version` and `V` in `eta-tracker.user.js`, run `node tools/fit.js` to compare REPLAY with LIVE, then push.

## Rules
- Never commit prompt text, names or emails. Rows hold numbers, ids and fixed keywords only (safe for a public repo; the page needs public for free Pages).
- The page (index.html) is served by GitHub Pages from `main`; it reads `data/eta.csv` live, so no build step.
