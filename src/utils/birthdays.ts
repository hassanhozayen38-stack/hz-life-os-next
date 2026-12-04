import { wholeNumber } from './taskReminders';

export function parsePersonBirthday(day: string, month: string, year: string) {
  if (!day.trim() && !month.trim() && !year.trim()) return {};
  const d = wholeNumber(day, 1, 31);
  const m = wholeNumber(month, 1, 12);
  const y = year.trim() ? wholeNumber(year, 1900, new Date().getFullYear()) : undefined;
  if (!d || !m || year.trim() && !y) return;
  const date = new Date(Date.UTC(y ?? 2000, m - 1, d));
  if (date.getUTCMonth() !== m - 1) return;
  return { birthday: String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'), birthYear: y };
}

export function birthdayOnOrAfter(birthday: string, today: string) {
  if (!/^\d{2}-\d{2}$/.test(birthday)) return;
  for (let year = Number(today.slice(0, 4)); year <= Number(today.slice(0, 4)) + 8; year++) {
    const date = year + '-' + birthday;
    const utc = new Date(date + 'T12:00:00Z');
    if (date >= today && Number.isFinite(utc.valueOf()) && utc.toISOString().startsWith(date)) return date;
  }
}
