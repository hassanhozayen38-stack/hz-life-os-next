import { useEffect, useRef, useState } from 'react';
import type { PersonItem } from '../types/lifeos';
import { googleRpc, type GoogleAccount } from './google';
import { platform } from './platform';
import { isActiveRecord } from './vault';

export type BirthdaySyncStatus = 'local' | 'needs-shared' | 'syncing' | 'synced' | 'permission' | 'retry';
type Contact = { id: string; name?: string; birthday?: string; timeZone?: string };

export function useGoogleBirthdays(people: PersonItem[], account: GoogleAccount | undefined, scope: string, demo: boolean) {
  const [status, setStatus] = useState<BirthdaySyncStatus>('local');
  const [retryCount, setRetry] = useState(0);
  const serial = useRef(Promise.resolve());
  // Do not rerun Calendar writes for edits to photos, phone numbers, contact logs, or follow-up plans.
  const payload = JSON.stringify(people.filter(person => person.birthday || person.birthdayTracked)
    .map((person): Contact => person.birthday && isActiveRecord(person)
      ? { id: person.id, name: person.name, birthday: person.birthday, timeZone: person.birthdayZone ?? 'Africa/Cairo' }
      : { id: person.id }).sort((a, b) => a.id.localeCompare(b.id)));
  const accountId = account?.id;
  const legacy = platform === 'Web' && !window.hzGoogle?.cloud && !window.hzGoogle?.shared;

  useEffect(() => {
    const contacts: Contact[] = JSON.parse(payload);
    if (!accountId || demo || !contacts.length) { setStatus('local'); return; }
    if (legacy) { setStatus('needs-shared'); return; }
    let obsolete = false;
    let timeout: number | undefined;
    const online = () => setRetry(value => value + 1);
    window.addEventListener('online', online);
    if (retryCount) setStatus('syncing');
    serial.current = serial.current.catch(() => {}).then(async () => {
      if (obsolete) return;
      const key = 'hz.birthdays.synced.' + scope;
      let synced: Record<string, string> = {};
      try { synced = JSON.parse(localStorage.getItem(key) ?? '{}') ?? {}; } catch { /* Rebuild the cache. */ }
      try {
        for (const contact of contacts) {
          const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(contact)));
          const stamp = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
          if (obsolete) return;
          if (synced[contact.id] === stamp) continue;
          setStatus('syncing');
          await googleRpc('calendar.birthday', accountId, contact);
          synced[contact.id] = stamp;
          localStorage.setItem(key, JSON.stringify(synced));
        }
        if (!obsolete) setStatus('synced');
      } catch (error) {
        if (obsolete) return;
        const permission = /جدّد ربط Google|اذن|إذن|403/.test((error as Error).message);
        setStatus(permission ? 'permission' : 'retry');
        if (!permission) timeout = window.setTimeout(online, 60_000);
      }
    });
    return () => {
      obsolete = true;
      if (timeout !== undefined) window.clearTimeout(timeout);
      window.removeEventListener('online', online);
    };
  }, [payload, accountId, scope, demo, retryCount, legacy]);

  return { status, retry: () => setRetry(value => value + 1) };
}
