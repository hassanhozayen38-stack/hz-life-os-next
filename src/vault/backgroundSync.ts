import { debtProfilesFrom, type DebtProfilePreference } from './debtPlans';
import type { ExpensePriority, TransactionItem, WalletItem } from '../types/lifeos';
import { todayIso } from '../utils/lifeOsLogic';
import { googleCalendar, googleTarget, readNativeAccount, type GoogleAccount } from './google';
import { nativeRequest, nativeVault } from './platform';
import { buildReminders, buildWidgetSummaries } from './summaries';
import { MarkdownVault } from './vault';
import { applyWidgetAction, financeWidgetData, getWidgetTimer, walletBalances, type WidgetAction } from './widgetActions';

export async function drainWidgetActions(vault: MarkdownVault, scope: string) {
  const actions = await nativeRequest<WidgetAction[]>('widgets.pending', { scope });
  if (!actions?.length) return false;
  for (const action of actions) applyWidgetAction(vault, action);
  await vault.flush();
  await vault.sync('native', nativeVault(scope));
  await vault.flush();
  return actions.map(action => action.uid);
}

export function acknowledgeWidgetActions(scope: string, ids: string[]) {
  return nativeRequest('widgets.acknowledge', { scope, ids });
}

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

export function saveWidgetCalendar(scope: string, events: Parameters<typeof buildWidgetSummaries>[0]['calendarEvents']) {
  const date = todayIso();
  localStorage.setItem('hz-widget-calendar.' + scope, JSON.stringify({ date, events: events.filter(event => event.date === date) }));
}

export async function publishAndroidWidgets(vault: MarkdownVault, scope: string, account?: GoogleAccount, refreshCalendar = false) {
  const settings = vault.read<{ id: string; value: { theme?: string; linuxTrayEnabled?: boolean } }>('preferences', [])
    .find(item => item.id === 'current')?.value;
  const date = todayIso();
  const calendarKey = 'hz-widget-calendar.' + scope;
  let googleEvents: Parameters<typeof buildWidgetSummaries>[0]['calendarEvents'] = [];
  if (account && refreshCalendar) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 1);
    try {
      googleEvents = await googleCalendar(account, start, end);
      saveWidgetCalendar(scope, googleEvents);
    } catch { /* Reuse today's last connected snapshot below. */ }
  }
  if (account && !googleEvents.length) {
    try {
      const cached = JSON.parse(localStorage.getItem(calendarKey) ?? 'null');
      if (cached?.date === date && Array.isArray(cached.events)) googleEvents = cached.events;
    } catch { /* An invalid cache does not prevent updating other widgets. */ }
  }
  const timer = getWidgetTimer(vault);
  const info = {
    account, focusTimer: timer, tasks: vault.read('tasks', []), habits: vault.read('habits', []),
    calendarEvents: [...vault.active<Parameters<typeof buildWidgetSummaries>[0]['calendarEvents'][number]>('calendarEvents'), ...googleEvents],
    books: vault.active('books'), people: vault.active('people'), debts: vault.active('debts'), flashcards: vault.active('flashcards'),
    paraItems: vault.active('paraItems'), notes: vault.active('notes'), journalEntries: vault.active('journalEntries'),
  } satisfies Parameters<typeof buildWidgetSummaries>[0];
  const transactions = vault.read<TransactionItem>('transactions', []);
  await nativeRequest('system.update', {
    scope, reminders: buildReminders({ ...info, events: info.calendarEvents, timer, transactions }), widgets: buildWidgetSummaries(info),
    finance: financeWidgetData(walletBalances(vault.active<WalletItem>('wallets'), transactions),
      vault.read<{ id: string; value: Record<string, ExpensePriority> }>('preferences', []).find(item => item.id === 'finance')?.value,
      info.debts, transactions, debtProfilesFrom(vault.read<DebtProfilePreference>('preferences', []), info.people)),
    theme: settings?.theme ?? 'dark', tray: settings?.linuxTrayEnabled ?? true,
  });
}

export async function runHeadlessSync() {
  try {
    const scope = await nativeRequest<string>('widgets.scope');
    const account = scope === 'local' ? undefined : await readNativeAccount();
    if (!scope || scope !== 'local' && account?.id !== scope) {
      await nativeRequest('sync.finished', { retry: false });
      return;
    }
    const widgetJob = new URLSearchParams(location.search).get('widget') === '1';
    const vault = new MarkdownVault(scope, true);
    await vault.initialize();
    await vault.sync('native', nativeVault(scope));
    const actions = await drainWidgetActions(vault, scope);
    await publishAndroidWidgets(vault, scope, account);
    if (actions) await acknowledgeWidgetActions(scope, actions);
    if (account && navigator.onLine) {
      try {
        await syncAndroidWorkspace(vault, account);
        await publishAndroidWidgets(vault, scope, account, true);
      } catch (error) { if (!widgetJob) throw error; }
    }
    await nativeRequest('sync.finished', { retry: false });
  } catch {
    await nativeRequest('sync.finished', { retry: true });
  }
}
