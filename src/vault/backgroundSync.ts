import { googleTarget, readNativeAccount, type GoogleAccount } from './google';
import { nativeRequest, nativeVault } from './platform';
import { buildReminders, buildWidgetSummaries } from './summaries';
import { MarkdownVault } from './vault';

export async function syncAndroidWorkspace(vault: MarkdownVault, account: GoogleAccount) {
  const local = nativeVault(account.id);
  await vault.sync('native', local);
  await vault.sync('drive', googleTarget(account));
  await vault.sync('native', local);
  await vault.flush();
  const lastSyncAt = new Date().toLocaleString('ar-EG');
  localStorage.setItem('hz-last-sync.' + account.id, lastSyncAt);
  return lastSyncAt;
}

export async function runHeadlessSync() {
  try {
    const account = await readNativeAccount();
    if (!account) {
      await nativeRequest('sync.finished', { retry: false });
      return;
    }
    const vault = new MarkdownVault(account.id, true);
    await vault.initialize();
    await syncAndroidWorkspace(vault, account);

    const settings = vault.read<{ id: string; value: { theme?: string; linuxTrayEnabled?: boolean } }>('preferences', [])
      .find(item => item.id === 'current')?.value;
    const timer = vault.read<{ id: string; value: Parameters<typeof buildReminders>[0]['timer'] }>('focusTimer', [])[0]?.value
      ?? { mode: 'focus' as const, secondsLeft: 1500, running: false, round: 1, focusMinutes: 25, shortBreakMinutes: 5,
        longBreakMinutes: 15, roundsBeforeLongBreak: 4, autoStartNext: false, pinnedFullscreen: false };
    const info = {
      account, focusTimer: timer, tasks: vault.read('tasks', []), habits: vault.read('habits', []),
      calendarEvents: vault.read('calendarEvents', []), books: vault.read('books', []), people: vault.read('people', []),
      debts: vault.read('debts', []), flashcards: vault.read('flashcards', []), paraItems: vault.read('paraItems', []),
      notes: vault.read('notes', []), journalEntries: vault.read('journalEntries', []),
    } satisfies Parameters<typeof buildWidgetSummaries>[0];
    await nativeRequest('system.update', {
      scope: account.id,
      reminders: buildReminders({ ...info, events: info.calendarEvents, timer }),
      widgets: buildWidgetSummaries(info),
      theme: settings?.theme ?? 'dark',
      tray: settings?.linuxTrayEnabled ?? true,
    });
    await nativeRequest('sync.finished', { retry: false });
  } catch {
    await nativeRequest('sync.finished', { retry: true });
  }
}
