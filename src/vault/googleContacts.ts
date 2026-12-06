import { useCallback, useEffect, useRef, useState } from 'react';
import type { PersonItem } from '../types/lifeos';
import { contactEmails, contactPhones } from '../utils/contacts';
import { googleRpc, type GoogleAccount } from './google';
import {
  autoLinkPeopleWithGoogleContacts,
  googleContactToDetails,
  matchLegacyDebtsToGoogleContacts,
  matchPersonToGoogleContact,
  mergeGoogleContactIntoPerson,
  type ContactMatchResult,
  type GoogleContactEntry,
} from './googleContactsMatch';
import { platform } from './platform';

export {
  autoLinkPeopleWithGoogleContacts,
  googleContactToDetails,
  matchLegacyDebtsToGoogleContacts,
  matchPersonToGoogleContact,
  mergeGoogleContactIntoPerson,
  type ContactMatchResult,
  type GoogleContactEntry,
};

export type GoogleContactsStatus = 'local' | 'needs-shared' | 'syncing' | 'synced' | 'permission' | 'retry';

export interface GoogleContactsApi {
  status: GoogleContactsStatus;
  contacts: GoogleContactEntry[];
  lastLinkedCount: number;
  refresh: () => Promise<number>;
  syncPerson: (person: PersonItem) => Promise<GoogleContactEntry | undefined>;
}

export function useGoogleContacts(
  people: PersonItem[],
  account: GoogleAccount | undefined,
  scope: string,
  demo: boolean,
  applyUpdates: (updates: PersonItem[], allContacts: GoogleContactEntry[]) => void,
): GoogleContactsApi {
  const [status, setStatus] = useState<GoogleContactsStatus>('local');
  const [contacts, setContacts] = useState<GoogleContactEntry[]>([]);
  const [lastLinkedCount, setLastLinkedCount] = useState(0);
  const peopleRef = useRef(people);
  peopleRef.current = people;
  const applyRef = useRef(applyUpdates);
  applyRef.current = applyUpdates;
  const accountId = account?.id;
  const legacy = platform === 'Web' && !window.hzGoogle?.cloud && !window.hzGoogle?.shared;

  const refresh = useCallback(async () => {
    if (!accountId || demo) {
      setStatus('local');
      setContacts([]);
      return 0;
    }
    if (legacy) {
      setStatus('needs-shared');
      return 0;
    }
    setStatus('syncing');
    try {
      const response = await googleRpc<{ contacts: GoogleContactEntry[] }>('contacts.list', accountId);
      const list = Array.isArray(response?.contacts) ? response.contacts : [];
      setContacts(list);
      const { updates, newlyLinked } = autoLinkPeopleWithGoogleContacts(peopleRef.current, list);
      applyRef.current(updates, list);
      setLastLinkedCount(newlyLinked);
      setStatus('synced');
      return newlyLinked;
    } catch (error) {
      const permission = /جدّد ربط Google|جهات اتصال Google|اذن|إذن|403|401/.test((error as Error).message);
      setStatus(permission ? 'permission' : 'retry');
      return 0;
    }
  }, [accountId, demo, legacy]);

  useEffect(() => {
    void refresh();
  }, [refresh, scope]);

  useEffect(() => {
    if (status !== 'synced' || !contacts.length || !people.length) return;
    const { updates, newlyLinked } = autoLinkPeopleWithGoogleContacts(people, contacts);
    if (updates.length) {
      applyRef.current(updates, contacts);
      if (newlyLinked) setLastLinkedCount(previous => previous + newlyLinked);
    }
  }, [status, contacts, people]);

  const syncPerson = useCallback(async (person: PersonItem): Promise<GoogleContactEntry | undefined> => {
    if (!accountId || demo || legacy) return undefined;
    if (person.syncToGoogleContacts === false && !person.googleContactResourceName) return undefined;
    try {
      const response = await googleRpc<{ contact: GoogleContactEntry }>('contacts.upsert', accountId, {
        resourceName: person.googleContactResourceName,
        name: person.name,
        phones: contactPhones(person),
        emails: contactEmails(person),
        birthday: person.birthday,
        birthYear: person.birthYear,
      });
      const saved = response?.contact;
      if (saved) {
        setContacts(previous => {
          const rest = previous.filter(item => item.resourceName !== saved.resourceName);
          return [saved, ...rest].sort((a, b) => a.name.localeCompare(b.name, 'ar'));
        });
        setStatus('synced');
      }
      return saved;
    } catch (error) {
      if (/جدّد ربط Google|جهات اتصال Google|اذن|إذن|403|401/.test((error as Error).message)) {
        setStatus('permission');
      }
      return undefined;
    }
  }, [accountId, demo, legacy]);

  return { status, contacts, lastLinkedCount, refresh, syncPerson };
}
