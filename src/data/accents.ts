export const ACCENTS = {
  sky: { label: 'سماوي', swatch: '#0ea5e9' },
  indigo: { label: 'نيلي', swatch: '#6366f1' },
  violet: { label: 'بنفسجي', swatch: '#8b5cf6' },
  emerald: { label: 'زمردي', swatch: '#10b981' },
  rose: { label: 'وردي محمر', swatch: '#f43f5e' },
  pink: { label: 'بينك', swatch: '#ec4899' },
  amber: { label: 'كهرماني', swatch: '#f59e0b' },
} as const;

export type Accent = keyof typeof ACCENTS;
export function resolveAccent(value?: string): Accent {
  return value && Object.hasOwn(ACCENTS, value) ? value as Accent : 'sky';
}
