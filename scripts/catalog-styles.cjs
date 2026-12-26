const fs = require('node:fs');
const path = require('node:path');

// Keep the catalog's ordered cascade in one production stylesheet. Let the
// normal CSS pipeline handle nested imports and relative asset resolution.
module.exports = function catalogStyles(source) {
  const sheets = [];
  for (const line of source.split('\n')) {
    const match = line.trim().match(/^@import ['"](\.\.\/[\w-]+\.css)['"];$/);
    if (!match) {
      if (line.includes('@import')) return source;
      sheets.push(line);
      continue;
    }
    const file = path.resolve(this.context, match[1]);
    this.addDependency(file);
    const css = fs.readFileSync(file, 'utf8');
    if (/@import|url\(\s*['"]?(?!['"]|\/|data:|https?:|%23|#)/i.test(css)) return source;
    sheets.push(css);
  }
  return sheets.join('\n');
};
