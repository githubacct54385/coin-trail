// Makes one HTML file with the whole game inside, so it can be sent to someone. Optional.
//   node tools/build.js   ->   dist/coin-trail.html
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
let html = read('index.html');
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/, (m, f) => `<style>\n${read(f)}\n</style>`);
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, f) => `<script>\n${read(f).replace(/<\/script>/g, '<\\/script>')}\n</script>`);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'coin-trail.html'), html);
console.log('dist/coin-trail.html', (html.length / 1024).toFixed(0) + ' KB');
