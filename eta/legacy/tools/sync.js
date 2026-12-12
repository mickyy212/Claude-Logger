// Copy eta-model.js into eta-tracker.user.js between the MODEL-START / MODEL-END markers.
//   node tools/sync.js          write it
//   node tools/sync.js --check  exit 1 if the userscript's copy is out of date
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), US = path.join(ROOT, 'eta-tracker.user.js');
const model = fs.readFileSync(path.join(ROOT, 'eta-model.js'), 'utf8')
  .replace("if (typeof module === 'object' && module.exports) module.exports = factory();\n  else root.EtaModel = factory();", 'module.exports = factory();');
const body = '  const EtaModel = (function () {\n    const module = { exports: {} };\n' +
  model.trim().split('\n').map(l => '    ' + l).join('\n') + '\n    return module.exports;\n  })();\n';
const s = fs.readFileSync(US, 'utf8');
const a = s.indexOf('\n', s.indexOf('// MODEL-START')) + 1, b = s.lastIndexOf('  // MODEL-END');
if (a <= 0 || b < a) { console.error('markers not found'); process.exit(1); }
const out = s.slice(0, a) + body + s.slice(b);
if (process.argv.includes('--check')) { if (out !== s) { console.error('userscript model is out of date: run node tools/sync.js'); process.exit(1); } console.log('model in sync'); }
else { fs.writeFileSync(US, out); console.log('model copied into eta-tracker.user.js'); }
