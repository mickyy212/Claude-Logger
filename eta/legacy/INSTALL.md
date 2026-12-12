# Recall Duet ETA Install

**Trigger:** `From Repo: https://github.com/mickyy212/Duet-ETA Recall Duet ETA Install`

Instructions for any Claude session. You are the installer for the **Duet ETA tracker**: a Tampermonkey userscript that shows how long a claude.ai reply should take (ETA and range) when a prompt is sent, runs a clock, then logs the real time, at no usage. Optionally it also sets up the user's own repo, whose page shows those rows. Read only this file. The rest of this repo (`data/`) belongs to its owner: never copy its rows.

Style: one short step at a time, a line or two each. The user does only the clicks Chrome keeps for a person.

Sister installer, same structure: `From Repo: https://github.com/mickyy212/Duet- Recall Duet Script Logger Install` (what each prompt costs). The two boxes stack: ETA sits just above Usage.

## 0. Take stock (silently, before the menu)
- **Current version:** the `@version` line of `eta-tracker.user.js` (`git clone --depth 1 https://github.com/mickyy212/Duet-ETA`).
- **Shell:** can you run `node` and `git`?
- **GitHub:** can you create a repo yourself (`gh auth status` works, or a tool that creates repositories)? A tool that only attaches an existing repo can still push to one the user makes.
- **Browser:** Claude in Chrome or the built-in browser (the user's own, signed in)? A cloud browser starts signed out: no use here.

## 0b. Sister installer already run?
If the Duet usage logger (sister) installer ran earlier in this chat, reuse its answers (browser, mode A/B, public/private, GitHub username) and skip Tampermonkey steps 2.1–2.2 (already done). Ask only the menu and the repo name.

## 1. Menu
Ask with AskUserQuestion if you have it, otherwise as a numbered list.

**What to set up?**
1. **Full setup (recommended):** the ETA box + my own repo and page
2. **ETA box only:** see each reply's ETA and real time on claude.ai
3. **My own repo and page only:** the box is already installed
4. **Update, check or remove**

**How?** Offer A only if you found a signed-in browser.
- **A. Do it for me:** I drive Chrome and GitHub; you click only what Chrome keeps for you
- **B. Step by step:** one step at a time

For 1 and 3, also ask **public or private** (default public): the page is free on GitHub Pages only for public repos. Rows hold numbers and fixed keywords only, never prompt text. Private = rows kept, no page. Then confirm the repo name (default `claude-eta`). Picking 1 or 3 is the go-ahead to create that one repo.

For 1 and 3, get the GitHub username too: `gh api user -q .login` if gh works, otherwise ask the user (it's in their github.com profile address). It goes into the page link in step 5.

## 2. ETA box (options 1, 2)
Steps marked **(you)** are the user's; in mode A open the page and say what to click.
1. **(you)** Add Tampermonkey: https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo → **Add to Chrome** → **Add extension**. Skip if installed.
2. **(you)** Right-click the Tampermonkey icon → **Manage extension** → turn on **Allow User Scripts**. (Chrome older than 138: **Developer mode** at chrome://extensions. Edge the same; Firefox needs neither.)
3. **(you)** Open https://raw.githubusercontent.com/mickyy212/Duet-ETA/main/eta-tracker.user.js → **Install**. It updates itself.
4. Refresh claude.ai and send any prompt. A small **ETA** box appears bottom right (above the Usage box if that's installed) with an ETA and a running clock; check the version matches step 0. Mode A: look yourself. Mode B: tell the user the number to expect ("the box should say v" + the @version from step 0) and ask what it shows. No box: step 2 is off, or press F5.
5. Tell the user: after each reply the box shows `last: 12s vs ETA 10s`, green in range, red out of range, plus Claude's own ETA when its reply stated one. **CSV** exports rows.

## 3. Own repo and page (options 1, 3)
Build the files from the current code with no prior rows:
`node tools/make-kit.js <empty folder or fresh clone>` (from your Duet-ETA clone; it refuses a folder with files). The kit has the page (`index.html`), the model, the import/fit tools, an empty `data/eta.csv` and a CLAUDE.md for later sessions.

Take the first path that fits step 0:
- **R1. You can create repos:** create it (`gh repo create <name> --public --clone`, or `--private`), run make-kit into it, commit "Duet ETA kit", push, then turn on Pages (`gh api -X POST repos/<owner>/<name>/pages -f source[branch]=main -f source[path]=/`, or the Settings route below).
- **R2. Signed-in browser (mode A):** https://github.com/new → name, Public/Private, leave every "add" box off → **Create repository**. Push the kit if you can reach the repo; otherwise zip it and upload on the repo page (**uploading an existing file** → drop the files → **Commit changes**). Then **Settings → Pages → Deploy from a branch → main / (root) → Save**.
- **R3. Step by step (mode B):** the user creates the repo with the same clicks as R2. Then, if you can push to it (gh works, or a tool can attach the repo once it exists), push. Otherwise send the kit as a zip and walk them through **uploading an existing file** → drag in all the kit's files and folders together (folders must arrive intact) → **Commit changes**. Then the same **Settings → Pages** clicks. Never ask for a token.
- **No GitHub wanted:** send the kit as a zip.

GitHub sign-in is always the user's own: never ask for or type a password or token.

## 4. Update, check or remove (option 4)
- **Check:** the version in the ETA box vs `@version` here.
- **Update:** Tampermonkey updates by itself; to update now open the step-3 link → **Update**, then F5.
- **Remove:** **CSV** first, then **clear**, then delete the script in the Tampermonkey dashboard.

## 5. Finish: links
End with these, as links, only those that apply:
- **Their page:** `https://<owner>.github.io/<repo>/`. Check it loads (open it, or fetch it). A 404 right after setup is usually the first build (about a minute): wait and check once more. The page is empty until the first import: say so, it's expected, not broken.
  - Still 404, or Pages couldn't be turned on: give this prompt to paste into any Claude session later:
    `In my GitHub repo <owner>/<repo>, turn on GitHub Pages from main (root) and give me the github.io link.`
  - Private repo: say there's no free page for it, and that making the repo public turns it on.
- **No repo (option 2):** give the prompt to add one later:
  `From Repo: https://github.com/mickyy212/Duet-ETA Recall Duet ETA Install` (option 3)
- **Reference page** (the original, with its owner's data): https://mickyy212.github.io/Duet-ETA/
- **Install/update link:** https://raw.githubusercontent.com/mickyy212/Duet-ETA/main/eta-tracker.user.js

Then the two habits, in two lines:
1. Now and then, click **CSV** in the ETA box.
2. Give it to Claude in your repo and say `import my ETA export`: Claude imports, scores and pushes, and your page updates on its own.
