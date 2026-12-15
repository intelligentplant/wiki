/* Loads the shared constants in `_data/vars.yml` with the standard library.
 *
 * The file is deliberately flat (`key: value`, no nesting) so the wiki tools,
 * which run on Node alone, do not need a YAML dependency. Values may be quoted
 * with single or double quotes; `#` comments and blank lines are ignored.
 */

const fs = require('fs');
const path = require('path');

function loadVars(repoRoot) {
  const file = path.join(repoRoot, '_data', 'vars.yml');
  const vars = {};
  if (!fs.existsSync(file)) return vars;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if (/^".*"$/.test(v) || /^'.*'$/.test(v)) v = v.slice(1, -1);
    vars[kv[1]] = v;
  }
  return vars;
}

module.exports = { loadVars };