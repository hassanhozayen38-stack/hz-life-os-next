import { mkdir, readFile, writeFile } from 'node:fs/promises';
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
const broker = (process.env.VITE_GOOGLE_BROKER_URL?.trim() || 'https://hz-life-os-992900006219.us-central1.run.app').replace(/\/$/, '');
if (broker && new URL(broker).origin !== broker) throw new Error('Apps Script broker must be an HTTPS origin');
if (broker && !broker.startsWith('https://')) throw new Error('Apps Script broker must use HTTPS');
const server = await readFile(resolve('platforms/apps-script/Code.gs'), 'utf8');
await writeFile(resolve(destination, 'Code.gs'), 'const SHARED_BROKER = ' + JSON.stringify(broker) + ';\n' + server);
const manifest = JSON.parse(await readFile(resolve('platforms/apps-script/appsscript.json'), 'utf8'));
// The existing personal deployment uses a default Cloud project that cannot enable Photos Picker.
if (process.env.HZ_GOOGLE_PHOTOS_PICKER !== '1') {
  manifest.oauthScopes = manifest.oauthScopes.filter(scope => !scope.endsWith('/photospicker.mediaitems.readonly'));
}
await writeFile(resolve(destination, 'appsscript.json'), JSON.stringify(manifest, null, 2) + '\n');
