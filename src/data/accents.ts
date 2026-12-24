export const ACCENTS = {
  sky: { label: 'سماوي', labelEn: 'Sky', swatch: '#0ea5e9' },
  indigo: { label: 'نيلي', labelEn: 'Indigo', swatch: '#6366f1' },
  violet: { label: 'بنفسجي', labelEn: 'Violet', swatch: '#8b5cf6' },
  emerald: { label: 'زمردي', labelEn: 'Emerald', swatch: '#10b981' },
  rose: { label: 'وردي محمر', labelEn: 'Rose', swatch: '#f43f5e' },
  pink: { label: 'بينك', labelEn: 'Pink', swatch: '#ec4899' },
  amber: { label: 'كهرماني', labelEn: 'Amber', swatch: '#f59e0b' },
  custom: { label: 'مخصص', labelEn: 'Custom', swatch: '#0ea5e9' },
} as const;

export type Accent = keyof typeof ACCENTS;

const HEX_RE = /^#[0-9a-f]{6}$/i;

export function resolveAccent(value?: string): Accent {
  return value && Object.hasOwn(ACCENTS, value) ? (value as Accent) : 'sky';
}

export function resolveAccentHex(accent?: string, customHex?: string): string {
  const resolved = resolveAccent(accent);
  if (resolved === 'custom' && customHex && HEX_RE.test(customHex)) {
    return customHex;
  }
  return ACCENTS[resolved].swatch;
}

const SKY_STOPS: [string, string][] = [
  ['50', 'color-mix(in srgb, __HEX__ 10%, white)'],
  ['100', 'color-mix(in srgb, __HEX__ 18%, white)'],
  ['200', 'color-mix(in srgb, __HEX__ 34%, white)'],
  ['300', 'color-mix(in srgb, __HEX__ 56%, white)'],
  ['400', 'color-mix(in srgb, __HEX__ 80%, white)'],
  ['500', '__HEX__'],
  ['600', 'color-mix(in srgb, __HEX__ 86%, black)'],
  ['700', 'color-mix(in srgb, __HEX__ 72%, black)'],
  ['800', 'color-mix(in srgb, __HEX__ 56%, black)'],
  ['900', 'color-mix(in srgb, __HEX__ 42%, black)'],
  ['950', 'color-mix(in srgb, __HEX__ 26%, black)'],
];

export function applyAccentToDocument(accent?: string, customHex?: string): string {
  const resolved = resolveAccent(accent);
  const hex = resolveAccentHex(resolved, customHex);
  if (typeof document === 'undefined') return hex;
  const html = document.documentElement;
  if (resolved === 'sky' || resolved === 'custom') delete html.dataset.accent;
  else html.dataset.accent = resolved;

  if (resolved === 'custom') {
    for (const [stop, expr] of SKY_STOPS) {
      html.style.setProperty(`--color-sky-${stop}`, expr.replace('__HEX__', hex));
    }
  } else {
    for (const [stop] of SKY_STOPS) {
      html.style.removeProperty(`--color-sky-${stop}`);
    }
  }
  html.style.setProperty('--hz-accent-hex', hex);
  return hex;
}
