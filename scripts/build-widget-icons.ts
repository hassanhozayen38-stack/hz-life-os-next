import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BookOpen, ListChecks, Wallet } from 'lucide-react';
import { APP_REGISTRY } from '../src/data/appRegistry';
import { FINANCE_CATEGORIES } from '../src/data/financeCategories';
import { ICON_REGISTRY } from '../src/components/BrandMark';

const folder = 'platforms/android/app/src/main/res/drawable';
mkdirSync(folder, { recursive: true });
const financeIcons = new Set(FINANCE_CATEGORIES.flatMap(parent => [parent.iconName, ...(parent.children ?? []).map(child => child.iconName)]));
const icons = process.argv.includes('--finance') ? [...financeIcons].map(name => ({
  id: 'finance_' + name.toLowerCase(), icon: ICON_REGISTRY[name]?.Icon ?? Wallet,
})) : [
  ...APP_REGISTRY.map(app => ({ id: app.id, icon: ICON_REGISTRY[app.iconName]?.Icon })),
  { id: 'review', icon: ListChecks }, { id: 'reader', icon: BookOpen }, { id: 'debts', icon: Wallet },
];
for (const { id, icon } of icons) {
  if (!icon) throw new Error('Missing icon for ' + id);
  const svg = renderToStaticMarkup(createElement(icon)).replace(/currentColor/g, '#ffffff');
  const output = spawnSync('magick', ['-background', 'none', '-density', '384', 'svg:-', '-resize', '96x96', folder + '/widget_' + id + '.png'], {
    input: svg, stdio: ['pipe', 'inherit', 'inherit'],
  });
  if (output.status !== 0) throw new Error('Failed to render icon for ' + id);
}
