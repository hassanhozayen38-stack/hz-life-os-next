import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const build = resolve('dist');
const destination = resolve('build/apps-script');
const compiled = new Map();
await mkdir(destination, { recursive: true });
let html = await readFile(resolve(build, 'index.html'), 'utf8');

for (const [expression, start, end] of [
  [/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/g, '<script type="module">', '</script>'],
  [/<link\b[^>]*rel="stylesheet"[^>]*href="(\.\/[^"]+)"[^>]*>/g, '<style>', '</style>'],
]) {
  for (const match of html.matchAll(expression)) {
    if (!match[1].startsWith('./')) continue;
    const content = await readFile(resolve(build, match[1]), 'utf8');
    const key = start.startsWith('<style') ? 'ApplicationStyles' : 'ApplicationScript';
    const safe = content.replace(/<\/(script|style)/gi, '<\\/$1');
    compiled.set(key, start + safe + end);
    html = html.replace(match[0], () => '<?!= include_("' + key + '") ?>');
  }
}
html = html.replace('</head>', '<script>window.hzGoogle = <?!= bootstrap ?>;</script></head>');
await writeFile(resolve(destination, 'Index.html'), html);
for (const [name, contents] of compiled) await writeFile(resolve(destination, name + '.html'), contents);
for (const file of ['Code.gs', 'appsscript.json']) {
  await cp(resolve('platforms/apps-script', file), resolve(destination, file));
}
