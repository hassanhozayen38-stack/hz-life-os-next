import { readFile, writeFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WelcomeScreen } from '../src/components/WelcomeScreen.tsx';
import { ACCENTS } from '../src/data/accents.ts';

const [logo, css, arabic, latin] = await Promise.all([
  readFile('platforms/android/app/src/main/res/drawable/hz_logo.png'),
  readFile('src/components/welcome.css', 'utf8'),
  readFile('node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-400-normal.woff2'),
  readFile('node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-700-normal.woff2'),
]);
const fonts = [
  { family: 'IBM Plex Sans Arabic', weight: 400, bytes: arabic },
  { family: 'Plus Jakarta Sans', weight: 700, bytes: latin },
].map(({ family, weight, bytes }) =>
  `@font-face{font-family:"${family}";font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${bytes.toString('base64')}) format("woff2")}`,
).join('');
const accents = Object.entries(ACCENTS).map(([name, value]) =>
  `.hz-welcome[data-welcome-accent="${name}"]{--welcome-accent:${value.swatch}}`,
).join('');
const screen = renderToStaticMarkup(createElement(WelcomeScreen, {
  logo: 'data:image/png;base64,' + logo.toString('base64'),
  children: createElement('a', { className: 'hz-welcome__primary', href: '/web/start' }, 'الدخول بحساب Google'),
}));
await writeFile('dist/welcome.html', '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>HZ Life OS</title><style>body{margin:0}' + fonts + css + accents + '</style></head><body>' + screen + '</body></html>');
