// npm run build -- <game>: puts a game in one file, <game>/dist/<game>.html, and prints what the
// office's list (multica-office/src/games.js) needs to know about it.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
const id = process.argv[2];
if (!id || !fs.existsSync(path.join(root, id, 'index.html'))) {
  console.error('Usage: npm run build -- <game folder>');
  process.exit(1);
}
const { output } = await build({
  root: path.join(root, id), logLevel: 'warn', configFile: false,
  build: { write: false, assetsInlineLimit: () => true, cssCodeSplit: false, modulePreload: false, target: 'es2022', chunkSizeWarningLimit: Infinity, rolldownOptions: { output: { codeSplitting: false } } },
});
const scripts = output.filter((o) => o.type === 'chunk');
const styles = output.filter((o) => o.fileName.endsWith('.css'));
let page = String(output.find((o) => o.fileName === 'index.html').source);
for (const o of [...scripts, ...styles]) {
  const name = o.fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tag = new RegExp(`<(script|link)\\b[^>]*${name}[^>]*>(</script>)?`);
  if (!tag.test(page)) throw new Error(`${o.fileName} has no place in the page`);
  page = page.replace(tag, () => (o.type === 'chunk'
    ? `<script type="module">${o.code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script>`
    : `<style>${String(o.source).replace(/<\/style/gi, '<\\/style')}</style>`));
}
const left = output.filter((o) => o.fileName !== 'index.html' && !scripts.includes(o) && !styles.includes(o));
if (left.length) throw new Error(`Not in the file: ${left.map((o) => o.fileName).join(', ')}`);

const file = path.join(root, id, 'dist', `${id}.html`);
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, page);
const bytes = fs.readFileSync(file);
console.log(`${file}\nbytes: ${bytes.length}\nsha256: '${createHash('sha256').update(bytes).digest('hex')}'`);
