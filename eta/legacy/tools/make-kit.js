// Build a blank copy of this repo for someone else: same code, no rows, their own README/CLAUDE.md.
//   node tools/make-kit.js <empty folder or fresh clone>
// The owner's README.md, CLAUDE.md, INSTALL.md and tools/make-kit.js are NOT copied: the kit gets its own.
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = path.resolve(process.argv[2] || '');
if (!process.argv[2]) { console.error('usage: node tools/make-kit.js <folder>'); process.exit(1); }
if (fs.existsSync(OUT) && fs.readdirSync(OUT).filter(f => f !== '.git').length) { console.error(`refused: ${OUT} already has files`); process.exit(1); }
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const put = (rel, body) => { const d = path.join(OUT, rel); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.writeFileSync(d, body); };
const copy = rel => put(rel, read(rel));

const ver = (read('eta-tracker.user.js').match(/@version\s+(\S+)/) || [])[1] || '?';
let commit = '?'; try { commit = execSync('git rev-parse --short HEAD', { cwd: ROOT, encoding: 'utf8' }).trim(); } catch {}
const RAW = 'https://raw.githubusercontent.com/mickyy212/Duet-ETA/main/eta-tracker.user.js';
const TRIGGER = 'From Repo: https://github.com/mickyy212/Duet-ETA Recall Duet ETA Install';

['eta-model.js', 'eta-tracker.user.js', '.gitignore', 'tools/import.js', 'tools/fit.js', 'tools/sync.js'].forEach(copy);

// Page: the repo link must never point at the owner's repo. The page sets it from the github.io
// address; anywhere else (local preview, private repo) the link is hidden.
const page = read('index.html')
  .replace('<a id="repo" href="https://github.com/mickyy212/Duet-ETA">', '<a id="repo" href="#">')
  .replace("if (/github\\.io$/.test(location.hostname) && r) $('repo').href = `https://github.com/${o}/${r}`; })();",
           "if (/github\\.io$/.test(location.hostname) && r) $('repo').href = `https://github.com/${o}/${r}`; else $('repo').style.display = 'none'; })();");
if (page.includes('github.com/mickyy212/Duet-ETA"') || !page.includes("$('repo').style.display = 'none'")) {
  console.error('refused: could not reset the repo link in index.html (page changed? update tools/make-kit.js)'); process.exit(1);
}
put('index.html', page);

put('data/eta.csv', read('data/eta.csv').split('\n')[0] + '\n');
put('KIT.txt', `Built from github.com/mickyy212/Duet-ETA at ${commit}, tracker v${ver}, ${new Date().toISOString().slice(0, 10)}.\n`);
put('README.md', `# My Claude reply times

How long each claude.ai reply takes (ETA vs real time), logged by the Duet ETA tracker.
Kit from [mickyy212/Duet-ETA](https://github.com/mickyy212/Duet-ETA) (see KIT.txt). Starts empty: every row here is mine.

**My page:** \`https://<owner>.github.io/<repo>/\` (GitHub Pages from \`main\`, root). It reads \`data/eta.csv\` live.
It stays empty until the first import.

## Tracker
Tampermonkey userscript, installed from ${RAW}
It updates itself. A small **ETA** box on claude.ai (bottom right) shows the ETA, its range and a running clock.

## Add my data
1. In the ETA box on claude.ai, click **CSV**.
2. Give the file to Claude and say: \`import my ETA export\`.
   Claude runs \`node tools/import.js <file>\`, then \`node tools/fit.js\`, and pushes.

Files: \`data/eta.csv\` (one row per reply), \`data/eta-fit.json\` (latest score), \`eta-model.js\` (the model).
`);
put('CLAUDE.md', `# Instructions for Claude sessions in this repo

This is the user's own Duet ETA log (kit). Only the user's rows are here.

## "import my ETA export" (or the user attaches a duet-eta-*.csv)
1. Copy the file into its own temp folder, then \`node tools/import.js <file>\`. If it refuses, stop and say why.
2. \`node tools/fit.js\` and quote its first line.
3. Commit \`data/\` and push to \`main\`. Ask before the first push in a session unless the user said "permission granted".

## "my page link" / "where's my page"
The page is \`https://<owner>.github.io/<repo>/\` (owner and repo from \`git remote get-url origin\`). Check it loads. If it 404s: GitHub Pages is off (turn it on: Settings → Pages → Deploy from a branch → \`main\` / root; free only for public repos), or it's still building (first build takes about a minute). An empty page before the first import is expected. Give the link in your reply.

## Rules
- Never commit prompt text, names or emails. Rows hold numbers, ids and fixed keywords only.
- Public or private is the user's choice: the page needs public (free Pages).
- Don't edit eta-model.js or the userscript here: the tracker updates itself from mickyy212/Duet-ETA.
- Tracker problems or a newer version: say \`${TRIGGER}\` (option 4).
`);
console.log(`blank kit written to ${OUT} (tracker v${ver}, Duet-ETA ${commit}), no data rows.`);
