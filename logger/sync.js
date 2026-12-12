// Copy the models into logger/duet-logger.user.js between their markers:
//   logger/usage-model.js → MODEL-START / MODEL-END (UsageModel)
//   eta/eta-model.js      → ETA-MODEL-START / ETA-MODEL-END (EtaModel, v0.7.0: reply time, silent)
//   node logger/sync.js          write them
//   node logger/sync.js --check  exit 1 if the userscript's copy is out of date
const fs = require('fs'), path = require('path');
const US = path.join(__dirname, 'duet-logger.user.js');
function block(file, name) {
  const model = fs.readFileSync(file, 'utf8')
    .replace(`if (typeof module === 'object' && module.exports) module.exports = factory();\n  else root.${name} = factory();`, 'module.exports = factory();');
  if (model.includes(`root.${name} = factory()`)) { console.error(`${file}: module wrapper not recognised`); process.exit(1); }
  return `  const ${name} = (function () {\n    const module = { exports: {} };\n` +
    model.trim().split('\n').map(l => '    ' + l).join('\n') + '\n    return module.exports;\n  })();\n';
}
function put(s, start, end, body) {
  const a = s.indexOf('\n', s.indexOf(start)) + 1, b = s.lastIndexOf(end);
  if (s.indexOf(start) < 0 || b < a) { console.error(`markers ${start} not found`); process.exit(1); }
  return s.slice(0, a) + body + s.slice(b);
}
const s = fs.readFileSync(US, 'utf8');
let out = put(s, '// MODEL-START', '  // MODEL-END', block(path.join(__dirname, 'usage-model.js'), 'UsageModel'));
out = put(out, '// ETA-MODEL-START', '  // ETA-MODEL-END', block(path.join(__dirname, '..', 'eta', 'eta-model.js'), 'EtaModel'));
if (process.argv.includes('--check')) { if (out !== s) { console.error('userscript models are out of date: run node logger/sync.js'); process.exit(1); } console.log('models in sync'); }
else { fs.writeFileSync(US, out); console.log('models copied into duet-logger.user.js'); }
