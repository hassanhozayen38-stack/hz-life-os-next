import { useGoogleBirthdays, type BirthdaySyncStatus } from '../vault/googleBirthdays';
import { googleContactToDetails, matchLegacyDebtsToGoogleContacts, useGoogleContacts, type GoogleContactEntry, type GoogleContactsApi } from '../vault/googleContacts';
import { debtPaymentError, debtProfilesFrom, saveAdditionalDebtPlan, saveDebtContact, saveDebtPlan, type DebtContactInput, type DebtProfilePreference, type DebtTerms } from '../vault/debtPlans';
import { sendWebNotification } from '../components/NotificationGuide';
import { accruedTransactions, activeTransactions, saveTransactionRecord, transferRecords, type TransferFee } from '../vault/financeRecords';
import { EMPTY_FOCUS, financeWidgetData, taskSuccessor, walletBalances } from '../vault/widgetActions';
import { acknowledgeWidgetActions, drainWidgetActions, syncAndroidWorkspace, publishAndroidWidgets, saveWidgetCalendar } from '../vault/backgroundSync';
import { createCropAttachment, encodeRecord, isAttachmentPath, jpegPrefix } from '../vault/markdown';
import { ACCENTS, applyAccentToDocument, resolveAccent } from '../data/accents';
import { applyFavicon, buildAccentIconPngDataUrl } from '../data/appIcon';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  INITIAL_BOOKS,
  INITIAL_BUDGETS,
  INITIAL_CALENDAR_EVENTS,
  INITIAL_DEBTS,
  INITIAL_FLASHCARDS,
  INITIAL_FOCUS_SESSIONS,
  INITIAL_HABITS,
  INITIAL_INBOX_CAPTURES,
  INITIAL_JOURNAL,
  INITIAL_NOTES,
  INITIAL_NOTIFICATIONS,
  INITIAL_PARA,
  INITIAL_PEOPLE,
  INITIAL_SAVINGS_GOALS,
  INITIAL_SETTINGS,
  INITIAL_SYNC,
  INITIAL_TASKS,
  INITIAL_TRANSACTIONS,
  INITIAL_WALLETS,
} from '../data/seedData';
import type {
  AppId,
  AppSettings,
  BookHighlight,
  BookItem,
  BudgetItem,
  CalendarEventItem,
  DebtItem,
  DebtProfile,
  DesignVariant,
  ExpensePriority,
  FlashcardItem,
  FocusSessionRecord,
  HabitItem,
  InboxCaptureItem,
  JournalEntry,
  JourneyProgress,
  KnowledgeNote,
  NotificationItem,
  ParaItem,
  PersonItem,
  SavingsGoalItem,
  SyncState,
  TaskItem,
  TransactionItem,
  WalletItem,
} from '../types/lifeos';
import {
  calculateNextSrsReview,
  getCategoryPriorityKey,
  shiftIsoDate,
  TODAY_ISO,
  todayIso,
  nextOccurrence,
  type SrsRating,
} from '../utils/lifeOsLogic';
import { playLifeOsSound } from '../utils/sound';
import { isActiveRecord, MarkdownVault, useActiveRecords, useRecords, useVaultValue } from '../vault/vault';
import {
  clearLocalGoogleSession,
  currentDeviceId,
  googleCalendar,
  googleConfigured,
  googleTarget,
  googleWorkspaceScope,
  heartbeatAuthorizedDevice,
  isAppsScriptWeb,
  listAuthorizedDevices,
  revokeAuthorizedDevice,
  type GoogleAccount,
} from '../vault/google';
import { classifySyncError, type SyncRecoveryAction } from '../vault/syncErrors';
import { directoryVault, nativeRequest, nativeVault, platform, storeDirectory } from '../vault/platform';
import { APP_REGISTRY } from '../data/appRegistry';
import { sendFocusWebhook, startBackgroundSound } from '../vault/focus';
import { buildDueNotifications, buildReminders, buildWidgetSummaries } from '../vault/summaries';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'info' | 'error';
  undoLabel?: string;
  onUndo?: () => void;
}

export interface SyncNowResult {
  ok: boolean;
  error?: string;
  action?: SyncRecoveryAction;
}

export type SimulatedUiState = 'normal' | 'loading' | 'offline' | 'error';

export interface FocusTimerState {
  mode: 'focus' | 'short_break' | 'long_break';
  secondsLeft: number;
  running: boolean;
  round: number;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  roundsBeforeLongBreak: number;
  autoStartNext: boolean;
  selectedTaskId?: string;
  selectedProjectId?: string;
  pinnedFullscreen: boolean;
  endsAt?: number;
  controlToken?: string;
  notificationActive?: boolean;
  backgroundSound?: 'off' | 'brown' | 'white';
  webhookUrl?: string;
  webhookEnabled?: boolean;
  presets?: { id: string; title: string; focus: number; short: number; long: number }[];
}

interface LifeOSContextValue {
  variant: DesignVariant;
  setVariant: (v: DesignVariant) => void;
  activeApp: AppId;
  navigateToApp: (app: AppId, opts?: { focusItemId?: string; fromContext?: string }) => void;
  contextReturnLabel: string | null;
  returnToContext: () => void;
  focusedItemId: string | null;
  clearFocusedItem: () => void;

  // Global overlays
  searchOpen: boolean;
  setSearchOpen: (v: boolean) => void;
  quickAddOpen: boolean;
  setQuickAddOpen: (v: boolean) => void;
  notificationsOpen: boolean;
  setNotificationsOpen: (v: boolean) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (v: boolean) => void;
  allAppsOpen: boolean;
  setAllAppsOpen: (v: boolean) => void;

  // Simulated global UI states (Loading / Offline / Error preview)
  uiState: SimulatedUiState;
  setUiState: (s: SimulatedUiState) => void;

  // Settings & Sync
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  sync: SyncState;
  setSync: React.Dispatch<React.SetStateAction<SyncState>>;
  account?: GoogleAccount;
  connectAccount: () => Promise<boolean>;
  syncNow: () => Promise<SyncNowResult>;
  refreshDevices: () => Promise<void>;
  revokeDevice: (deviceId: string) => Promise<void>;
  vault: MarkdownVault;
  attachFolder: () => Promise<void>;
  reloadFolder: () => Promise<void>;

  // Data Collections
  tasks: TaskItem[];
  addTask: (partial: Partial<TaskItem> & { title: string }) => TaskItem;
  updateTask: (id: string, patch: Partial<TaskItem>) => void;
  toggleTaskComplete: (id: string) => void;
  softDeleteTask: (id: string) => void;
  restoreTask: (id: string) => void;

  calendarEvents: CalendarEventItem[];
  addCalendarEvent: (ev: Omit<CalendarEventItem, 'id'>) => void;

  paraItems: ParaItem[];
  addParaItem: (item: Omit<ParaItem, 'id' | 'updatedAt'>) => ParaItem;
  updateParaItem: (id: string, patch: Partial<ParaItem>) => void;
  archiveParaItem: (id: string) => void;
  restoreParaItem: (id: string) => void;

  habits: HabitItem[];
  addHabit: (h: Omit<HabitItem, 'id' | 'logs'>) => void;
  updateHabit: (habitId: string, patch: Partial<Omit<HabitItem, 'id'>>) => void;
  toggleHabitDate: (habitId: string, dateIso: string, quantityValue?: number) => void;
  deleteHabit: (habitId: string) => void;
  restoreHabit: (habitId: string) => void;

  focusTimer: FocusTimerState;
  setFocusTimer: React.Dispatch<React.SetStateAction<FocusTimerState>>;
  focusSessions: FocusSessionRecord[];
  startPauseFocus: () => void;
  resetFocus: () => void;
  skipFocusPhase: () => void;
  finishFocusEarly: () => void;

  books: BookItem[];
  addBook: (book: Omit<BookItem, 'id'>) => BookItem;
  updateBook: (id: string, patch: Partial<BookItem>) => void;
  addBookHighlight: (bookId: string, hl: Omit<BookHighlight, 'id' | 'bookId' | 'createdAt'>) => BookHighlight;
  attachmentUrl: (attachment?: string) => string | undefined;
  updateBookHighlight: (bookId: string, id: string, patch: Partial<BookHighlight>) => void;
  convertHighlightToNote: (bookId: string, hlId: string) => void;
  convertHighlightToCard: (bookId: string, hlId: string) => void;

  inboxCaptures: InboxCaptureItem[];
  addInboxCapture: (text: string) => void;
  convertCapture: (captureId: string, target: 'note' | 'task' | 'project' | 'review' | 'journal' | 'resource', answer?: string) => void;

  notes: KnowledgeNote[];
  addNote: (note: Omit<KnowledgeNote, 'id' | 'updatedAt' | 'revisions'>) => KnowledgeNote;
  updateNote: (id: string, patch: Partial<KnowledgeNote>) => void;
  softDeleteNote: (id: string) => void;
  restoreNote: (id: string) => void;

  flashcards: FlashcardItem[];
  addFlashcard: (card: Omit<FlashcardItem, 'id' | 'easeFactor' | 'intervalDays' | 'repetitions' | 'dueDate'>) => void;
  reviewFlashcard: (cardId: string, rating: SrsRating) => void;

  wallets: WalletItem[];
  saveWallet: (value: Omit<WalletItem, 'id'>, id?: string) => void;
  saveBudget: (value: Omit<BudgetItem, 'id'>, id?: string) => void;
  saveSavingsGoal: (value: Omit<SavingsGoalItem, 'id'>, id?: string) => void;
  addDebtInstallment: (sourceId: string, value: DebtTerms, contact?: DebtContactInput) => DebtItem | undefined;
  saveDebt: (value: DebtTerms, contact: DebtContactInput, id?: string) => DebtItem;
  saveDebtProfile: (contact: DebtContactInput) => void;
  toggleWalletInclude: (walletId: string) => void;
  transactions: TransactionItem[];
  addTransaction: (tx: Omit<TransactionItem, 'id'>, fee?: TransferFee) => string | undefined;
  updateTransaction: (id: string, patch: Partial<TransactionItem>, fee?: TransferFee | null) => string | undefined;
  deleteTransaction: (id: string) => void;
  restoreTransaction: (id: string) => void;
  categoryPriorityOverrides: Record<string, ExpensePriority>;
  setCategoryDefaultPriority: (category: string, subCategory: string | undefined, priority: ExpensePriority) => void;
  budgets: BudgetItem[];
  savingsGoals: SavingsGoalItem[];
  debts: DebtItem[];
  debtProfiles: DebtProfile[];

  people: PersonItem[];
  birthdaySync: { status: BirthdaySyncStatus; retry: () => void };
  googleContacts: GoogleContactsApi;
  logContactToday: (personId: string, note?: string) => void;
  updatePerson: (personId: string, patch: Partial<PersonItem>) => void;
  addPerson: (person: Omit<PersonItem, 'id' | 'logs'>) => string;

  journalEntries: JournalEntry[];
  saveJournalEntry: (entry: JournalEntry) => void;

  notifications: NotificationItem[];
  snoozeNotification: (id: string, label: string) => void;
  dismissNotification: (id: string) => void;

  // Toasts & Journey tracker
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  journeys: JourneyProgress;
  markJourney: (key: keyof JourneyProgress) => void;
}

const LifeOSContext = createContext<LifeOSContextValue | null>(null);

function parseInitialLocation(): { variant: DesignVariant; app: AppId } {
  if (typeof window === 'undefined') return { variant: 'favorites-dock', app: 'home' };
  const params = new URLSearchParams(window.location.search);
  const a = params.get('app') as AppId | null;

  const validApps: AppId[] = ['home', 'tasks', 'calendar', 'para', 'habits', 'focus', 'library', 'knowledge', 'finances', 'relationships', 'journal', 'settings'];

  const app: AppId = a && validApps.includes(a) ? a : 'home';
  return { variant: 'favorites-dock', app };
}

export const DEMO_DATA = {
  tasks: INITIAL_TASKS, calendarEvents: INITIAL_CALENDAR_EVENTS, paraItems: INITIAL_PARA,
  habits: INITIAL_HABITS, focusSessions: INITIAL_FOCUS_SESSIONS, books: INITIAL_BOOKS,
  inboxCaptures: INITIAL_INBOX_CAPTURES, notes: INITIAL_NOTES, flashcards: INITIAL_FLASHCARDS,
  wallets: INITIAL_WALLETS, transactions: INITIAL_TRANSACTIONS, budgets: INITIAL_BUDGETS,
  savingsGoals: INITIAL_SAVINGS_GOALS, debts: INITIAL_DEBTS, people: INITIAL_PEOPLE,
  journalEntries: INITIAL_JOURNAL, notifications: INITIAL_NOTIFICATIONS,
};

const DEVICE_SETTINGS = { ...INITIAL_SETTINGS, androidNotificationsGranted: false };
const emptyOverrides: Record<string, ExpensePriority> = {};

export function LifeOSProvider({ children, account, connectAccount, vault, demo = false, viewing = false }: {
  children: React.ReactNode;
  account?: GoogleAccount;
  connectAccount: () => Promise<boolean>;
  vault: MarkdownVault;
  demo?: boolean;
  viewing?: boolean;
}) {
  const scope = googleWorkspaceScope(account);
  const vaultState = React.useSyncExternalStore(vault.subscribe, vault.getSnapshot);
  const attachments = useMemo(() => new Map(vaultState.files.filter(file => isAttachmentPath(file.path)).map(file => [file.path, file.text])), [vaultState.files]);
  const attachmentUrl = useCallback((reference?: string) => {
    if (!reference) return;
    if (/^data:image\/(jpeg|png|webp);base64,/.test(reference)) return reference;
    const encoded = attachments.get(reference);
    return encoded ? jpegPrefix + encoded : undefined;
  }, [attachments]);
  const vaultSaveError = React.useSyncExternalStore(vault.subscribe, vault.getSaveError);
  const [directory, setDirectory] = useState<FileSystemDirectoryHandle>();
  const initialLoc = useMemo(() => parseInitialLocation(), []);
  const [variant, setVariantState] = useState<DesignVariant>(initialLoc.variant);
  const [activeApp, setActiveApp] = useState<AppId>(initialLoc.app);
  const [contextReturnLabel, setContextReturnLabel] = useState<string | null>(null);
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [allAppsOpen, setAllAppsOpen] = useState(false);
  const [uiState, setUiState] = useState<SimulatedUiState>('normal');

  const [settings, setSettings] = useVaultValue(vault, 'preferences', DEVICE_SETTINGS);
  const [sync, setSync] = useState<SyncState>(() => demo ? { ...INITIAL_SYNC, syncing: false, synced: false } : {
    connected: Boolean(account),
    email: account?.email,
    workspaceName: 'HZ Life OS',
    driveFolder: window.hzGoogle?.shared || window.hzGoogle?.cloud ? 'My Drive / HZ Life OS · المساحة المشتركة' : 'My Drive / HZ Life OS',
    pendingCount: 0,
    offline: !navigator.onLine,
    syncing: Boolean(account && navigator.onLine),
    synced: false,
    lastSyncAt: localStorage.getItem('hz-last-sync.' + scope) ?? 'لم تبدأ المزامنة',
    devices: [],
  });
  const [googleEvents, setGoogleEvents] = useState<CalendarEventItem[]>([]);
  const activeSyncsRef = useRef(0);

  const refreshDevices = useCallback(async () => {
    if (!account || demo || viewing) return;
    try {
      const hb = await heartbeatAuthorizedDevice(account);
      if (hb.revoked) {
        await clearLocalGoogleSession('تم إنهاء جلسة هذا الجهاز من جهاز آخر. سجّل الدخول مجددًا.');
        return;
      }
      const list = await listAuthorizedDevices(account);
      const me = currentDeviceId();
      setSync(previous => ({
        ...previous,
        devices: list.map(dev => ({
          id: dev.id,
          name: dev.name,
          platform: dev.platform,
          lastSeen: dev.lastSeenMs ? new Date(dev.lastSeenMs).toLocaleString('ar-EG') : 'الآن',
          authorized: dev.authorized,
          current: dev.id === me,
        })),
      }));
    } catch (error) {
      const msg = (error as Error)?.message ?? '';
      if (msg.includes('إنهاء جلسة هذا الجهاز')) {
        await clearLocalGoogleSession(msg);
      }
    }
  }, [account, demo, viewing]);

  const revokeDevice = useCallback(async (deviceId: string) => {
    if (!account || demo || viewing) return;
    await revokeAuthorizedDevice(account, deviceId);
    const me = currentDeviceId();
    if (deviceId === me) {
      await clearLocalGoogleSession('تم إنهاء جلسة هذا الجهاز. سجّل الدخول مجددًا.');
      return;
    }
    setSync(previous => ({
      ...previous,
      devices: previous.devices.filter(d => d.id !== deviceId),
    }));
  }, [account, demo, viewing]);

  useEffect(() => {
    if (!account || demo || viewing) return;
    let lastCheck = 0;
    const check = () => {
      if (document.visibilityState === 'hidden' || !navigator.onLine) return;
      const now = Date.now();
      if (now - lastCheck < 15_000) return;
      lastCheck = now;
      void refreshDevices();
    };
    check();
    const interval = window.setInterval(check, 45_000);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [account, demo, viewing, refreshDevices]);
  const syncNow = useCallback(async (): Promise<SyncNowResult> => {
    if (demo) {
      activeSyncsRef.current += 1;
      setSync(previous => ({ ...previous, syncing: true, offline: false, syncError: undefined, syncErrorAction: undefined }));
      try {
        await new Promise(resolve => window.setTimeout(resolve, 450));
        const lastSyncAt = new Date().toLocaleString('ar-EG');
        setSync(previous => ({
          ...previous,
          lastSyncAt,
          pendingCount: 0,
          offline: false,
          synced: true,
          syncError: undefined,
          syncErrorAction: undefined,
          syncing: activeSyncsRef.current > 1,
        }));
        return { ok: true };
      } finally {
        activeSyncsRef.current = Math.max(0, activeSyncsRef.current - 1);
        if (activeSyncsRef.current === 0) setSync(previous => previous.syncing ? { ...previous, syncing: false } : previous);
      }
    }
    if (!account) return { ok: false, error: 'اربط حساب Google أولًا للمزامنة.' };
    if (!navigator.onLine) {
      setSync(previous => ({ ...previous, offline: true, syncing: false }));
      return { ok: false, error: 'أنت غير متصل بالإنترنت حاليًا. تعديلاتك محفوظة محليًا.' };
    }
    activeSyncsRef.current += 1;
    setSync(previous => ({ ...previous, syncing: true, offline: false }));
    try {
      try {
        const hb = await heartbeatAuthorizedDevice(account);
        if (hb.revoked) {
          await clearLocalGoogleSession('تم إنهاء جلسة هذا الجهاز من جهاز آخر. سجّل الدخول مجددًا.');
          return { ok: false, error: 'تم إنهاء جلسة هذا الجهاز من جهاز آخر. سجّل الدخول مجددًا.', action: 'relink' };
        }
      } catch (hbError) {
        const hbMsg = (hbError as Error)?.message ?? '';
        if (hbMsg.includes('إنهاء جلسة هذا الجهاز')) {
          await clearLocalGoogleSession(hbMsg);
          return { ok: false, error: hbMsg, action: 'relink' };
        }
      }
      await vault.sync('drive', googleTarget(account));
      const lastSyncAt = new Date().toLocaleString('ar-EG');
      localStorage.setItem('hz-last-sync.' + scope, lastSyncAt);
      setSync(previous => ({
        ...previous,
        lastSyncAt,
        offline: false,
        synced: true,
        syncError: undefined,
        syncErrorAction: undefined,
        syncing: activeSyncsRef.current > 1,
      }));
      return { ok: true };
    } catch (error) {
      const rawMsg = (error as Error)?.message ?? '';
      if (rawMsg.includes('إنهاء جلسة هذا الجهاز')) {
        await clearLocalGoogleSession(rawMsg);
        return { ok: false, error: rawMsg, action: 'relink' };
      }
      const classified = classifySyncError(error, {
        isAppsScript: isAppsScriptWeb(),
        isCloudWeb: Boolean(window.hzGoogle?.cloud),
        hasSharedLink: Boolean(window.hzGoogle?.sharedAvailable),
      });
      setSync(previous => ({
        ...previous,
        offline: !navigator.onLine,
        syncError: classified.message,
        syncErrorAction: classified.action,
        syncing: activeSyncsRef.current > 1,
      }));
      return { ok: false, error: classified.message, action: classified.action };
    } finally {
      activeSyncsRef.current = Math.max(0, activeSyncsRef.current - 1);
      if (activeSyncsRef.current === 0) setSync(previous => previous.syncing ? { ...previous, syncing: false } : previous);
    }
  }, [account, demo, scope, vault]);
  const handleConnectAccount = useCallback(async () => {
    const ok = await connectAccount();
    if (ok) {
      setSync(previous => ({ ...previous, connected: true, syncError: undefined, syncErrorAction: undefined }));
      window.dispatchEvent(new Event('hz-google-relinked'));
      void syncNow();
    }
    return ok;
  }, [connectAccount, syncNow]);

  const reloadFolder = useCallback(async (selected = directory) => {
    if (demo) return;
    if (platform !== 'Web') await vault.sync('native', nativeVault(scope));
    else if (selected) await vault.sync('directory', directoryVault(selected));
    else if (account) await syncNow();
    else throw new Error('اختر مجلد Markdown أو اربط حساب Google أولًا');
  }, [account, demo, directory, scope, syncNow, vault]);
  useEffect(() => {
    if (platform !== 'Android') return;
    const enabled = Boolean(account && googleConfigured() && !demo);
    void nativeRequest('sync.schedule', { enabled }).catch(error => setSync(previous => ({ ...previous, syncError: error.message })));
    if (demo) return;
    const run = async (widgetJob: boolean) => {
      try {
        const actions = await drainWidgetActions(vault, scope);
        if (actions || widgetJob) {
          await publishAndroidWidgets(vault, scope, account);
          if (actions) await acknowledgeWidgetActions(scope, actions);
        }
        if (enabled && account && (!widgetJob || navigator.onLine)) {
          if (widgetJob) {
            void syncAndroidWorkspace(vault, account).then(lastSyncAt => {
              setSync(previous => ({ ...previous, lastSyncAt, offline: false, syncError: undefined }));
            }).catch(() => {});
          } else {
            const lastSyncAt = await syncAndroidWorkspace(vault, account);
            setSync(previous => ({ ...previous, lastSyncAt, offline: false, syncError: undefined }));
          }
        }
        await nativeRequest('sync.finished', { retry: false });
      } catch {
        await nativeRequest('sync.finished', { retry: true });
      }
    };
    const bridge = window as Window & { hzRunBackgroundSync?: (widget: boolean) => Promise<void> };
    bridge.hzRunBackgroundSync = run;
    return () => { delete bridge.hzRunBackgroundSync; };
  }, [account, demo, scope, vault]);

  const attachFolder = useCallback(async () => {
    if (platform !== 'Web') {
      await nativeRequest('vault.open', { scope });
      return;
    }
    if (!window.showDirectoryPicker) throw new Error('هذا المتصفح يتيح استيراد وتنزيل الملفات من تبويب Markdown');
    const selected = await window.showDirectoryPicker({ mode: 'readwrite', id: 'hz-life-os' });
    await storeDirectory(scope, selected);
    setDirectory(selected);
    await reloadFolder(selected);
  }, [reloadFolder, scope]);

  useEffect(() => {
    if (demo || platform !== 'Web') return;
    void storeDirectory(scope).then(setDirectory).catch(() => {});
  }, [scope, demo]);

  useEffect(() => {
    if (demo || (platform === 'Web' && !directory)) return;
    const refresh = () => void reloadFolder().catch(error => setSync(previous => ({ ...previous, syncError: error.message })));
    refresh();
    const timer = window.setInterval(refresh, 5000);
    window.addEventListener('focus', refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [demo, directory, reloadFolder]);

  useEffect(() => {
    if (demo) return;
    const onOffline = () => setSync(previous => ({ ...previous, offline: true, syncing: false }));
    const onOnline = () => setSync(previous => ({ ...previous, offline: false }));
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [demo]);

  useEffect(() => {
    if (!account) return;
    let lastRefreshAt = 0;
    const refresh = () => {
      lastRefreshAt = Date.now();
      void syncNow();
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth() - 3, 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 13, 1);
      void googleCalendar(account, start, end)
        .then(events => {
          if (platform === 'Android') saveWidgetCalendar(scope, events);
          setGoogleEvents(events);
        })
        .catch(() => {
          // Keep Drive sync status independent from transient Google Calendar errors.
        });
    };
    const onResume = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRefreshAt > 30_000) refresh();
    };
    refresh();
    const timer = window.setInterval(refresh, 45_000);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', onResume);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', onResume);
    };
  }, [account, scope, syncNow]);

  useEffect(() => {
    if (!account) return;
    const timer = window.setTimeout(() => {
      if (navigator.onLine && vault.pendingFor('drive')) void syncNow();
    }, 1500);
    return () => clearTimeout(timer);
  }, [account, vaultState.files, syncNow, vault]);

  const [tasks, setTasks] = useRecords<TaskItem>(vault, 'tasks');
  const [calendarEvents, setCalendarEvents] = useActiveRecords<CalendarEventItem>(vault, 'calendarEvents');
  const [paraItems, setParaItems] = useActiveRecords<ParaItem>(vault, 'paraItems');
  const [habits, setHabits] = useRecords<HabitItem>(vault, 'habits');
  const [focusSessions, setFocusSessions] = useActiveRecords<FocusSessionRecord>(vault, 'focusSessions');
  const [storedBooks, setBooks] = useActiveRecords<BookItem>(vault, 'books');
  const [readingNotes, setReadingNotes] = useActiveRecords<BookHighlight>(vault, 'readingNotes');
  const books = useMemo(() => storedBooks.map(book => ({
    ...book, highlights: [...readingNotes.filter(note => note.bookId === book.id), ...book.highlights],
  })), [storedBooks, readingNotes]);
  const [inboxCaptures, setInboxCaptures] = useActiveRecords<InboxCaptureItem>(vault, 'inboxCaptures');
  const [notes, setNotes] = useRecords<KnowledgeNote>(vault, 'notes');
  const [flashcards, setFlashcards] = useActiveRecords<FlashcardItem>(vault, 'flashcards');
  const [storedWallets, setWallets] = useActiveRecords<WalletItem>(vault, 'wallets');
  const [storedTransactions] = useRecords<TransactionItem>(vault, 'transactions');
  const transactions = useMemo(() => activeTransactions(storedTransactions), [storedTransactions]);
  const [financePrefs, setFinancePrefs] = useRecords<{ id: string; value: Record<string, ExpensePriority> }>(vault, 'preferences');
  const categoryPriorityOverrides = financePrefs.find(item => item.id === 'finance')?.value ?? emptyOverrides;
  const setCategoryPriorityOverrides = useCallback((updater: (value: Record<string, ExpensePriority>) => Record<string, ExpensePriority>) => {
    setFinancePrefs(previous => [...previous.filter(item => item.id !== 'finance'), {
      id: 'finance', value: updater(previous.find(item => item.id === 'finance')?.value ?? emptyOverrides),
    }]);
  }, [setFinancePrefs]);
  const wallets = useMemo(() => walletBalances(storedWallets, transactions), [storedWallets, transactions]);
  const [storedBudgets, setBudgets] = useActiveRecords<BudgetItem>(vault, 'budgets');
  const budgets = useMemo(() => {
    const currentMonth = todayIso().slice(0, 7);
    return storedBudgets.map(budget => ({ ...budget, spent: transactions.filter(tx =>
      tx.type === 'expense' && tx.category === budget.category && tx.date.startsWith(currentMonth)
    ).reduce((total, tx) => total + Math.round(tx.amount * 100), 0) / 100 }));
  }, [storedBudgets, transactions]);
  const [savingsGoals, setSavingsGoals] = useActiveRecords<SavingsGoalItem>(vault, 'savingsGoals');
  const [debts] = useActiveRecords<DebtItem>(vault, 'debts');
  const [people, setPeople] = useActiveRecords<PersonItem>(vault, 'people');
  const debtProfiles = useMemo(() => debtProfilesFrom(financePrefs as unknown as DebtProfilePreference[], people), [financePrefs, people]);
  const [allPeople] = useRecords<PersonItem>(vault, 'people');
  const birthdaySync = useGoogleBirthdays(allPeople, account, scope, demo);
  const applyGoogleContactLinks = useCallback((updates: PersonItem[], allContacts: GoogleContactEntry[]) => {
    for (const person of updates) {
      saveDebtPlan(vault, undefined, undefined, person);
    }
    const activeDebts = vault.active<DebtItem>('debts');
    const activePeople = vault.active<PersonItem>('people');
    const profiles = debtProfilesFrom(vault.read('preferences', []), activePeople);
    for (const item of matchLegacyDebtsToGoogleContacts(activeDebts, profiles, activePeople, allContacts)) {
      saveDebtContact(vault, { profileId: item.profileId, details: googleContactToDetails(item.contact) }, undefined, item.debtId);
    }
  }, [vault]);
  const googleContacts = useGoogleContacts(people, account, scope, demo, applyGoogleContactLinks);
  const pushPersonToGoogle = useCallback((personId: string | undefined) => {
    if (!personId) return;
    const person = vault.active<PersonItem>('people').find(item => item.id === personId);
    if (!person) return;
    if (person.syncToGoogleContacts === false && !person.googleContactResourceName) return;
    void googleContacts.syncPerson(person).then(saved => {
      if (!saved) return;
      const latest = vault.active<PersonItem>('people').find(item => item.id === personId);
      if (!latest) return;
      const nowIso = new Date().toISOString();
      if (latest.googleContactResourceName === saved.resourceName && latest.googleContactSyncedAt) return;
      saveDebtPlan(vault, undefined, undefined, {
        ...latest,
        googleContactResourceName: saved.resourceName,
        googleContactSyncedAt: nowIso,
      });
    });
  }, [googleContacts, vault]);
  const [journalEntries, setJournalEntries] = useActiveRecords<JournalEntry>(vault, 'journalEntries');
  const [savedNotifications, setNotifications] = useActiveRecords<NotificationItem>(vault, 'notifications');

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [journeys, setJourneys] = useState<JourneyProgress>({
    quickAddTask: false,
    switchApps: false,
    calendarSchedule: false,
    habitPastLog: false,
    paraCoverPick: false,
    bookQuoteToCard: false,
    pomodoroControl: false,
    walletTransfer: false,
    googleSyncFlow: false,
  });

  const [focusTimer, saveFocusTimer] = useVaultValue(vault, 'focusTimer', EMPTY_FOCUS);
  const setFocusTimer = useCallback<React.Dispatch<React.SetStateAction<FocusTimerState>>>(action => {
    saveFocusTimer(previous => {
      const value = typeof action === 'function' ? action(previous) : action;
      const next = value.notificationActive === undefined && (value.running || previous.running)
        ? { ...value, notificationActive: true } : value;
      const keys = ['mode', 'secondsLeft', 'running', 'endsAt', 'round', 'focusMinutes', 'shortBreakMinutes',
        'longBreakMinutes', 'roundsBeforeLongBreak', 'autoStartNext', 'notificationActive'] as const;
      return keys.some(key => previous[key] !== next[key]) ? { ...next, controlToken: crypto.randomUUID() } : next;
    });
  }, [saveFocusTimer]);
  useEffect(() => {
    if (focusTimer.running && focusTimer.mode === 'focus' && focusTimer.backgroundSound && focusTimer.backgroundSound !== 'off') {
      return startBackgroundSound(focusTimer.backgroundSound);
    }
  }, [focusTimer.running, focusTimer.mode, focusTimer.backgroundSound]);
  useEffect(() => {
    if (platform !== 'Android') return;
    void nativeRequest('system.pin', { active: focusTimer.running && focusTimer.mode === 'focus' && focusTimer.pinnedFullscreen }).catch(() => {});
  }, [focusTimer.pinnedFullscreen, focusTimer.running, focusTimer.mode]);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `toast-${crypto.randomUUID()}`;
    setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const reminders = useMemo(() => buildReminders({
    tasks, events: [...calendarEvents, ...googleEvents], habits, people, debts, transactions, books, flashcards, timer: focusTimer,
  }), [tasks, calendarEvents, googleEvents, habits, people, debts, transactions, books, flashcards, focusTimer]);
  useEffect(() => {
    if (platform !== 'Web' || demo) return;
    const canNotify = () => window.top === window && typeof Notification !== 'undefined' && Notification.permission === 'granted';
    if ('serviceWorker' in navigator && window.isSecureContext && window.top === window) {
      void navigator.serviceWorker.register('./hz-notifications.js').catch(() => {});
    }
    const notified = new Set<string>();
    const poll = () => {
      const now = Date.now();
      for (const item of reminders) {
        const longGrace = item.app === 'tasks' || item.app === 'finances';
        if (item.at > now || now - item.at > (longGrace ? 15 * 60_000 : 60_000)) continue;
        const key = 'hz.notification.' + scope + '.' + item.id + '.' + item.at;
        if (notified.has(key) || localStorage.getItem(key)) continue;
        if (!canNotify() && document.visibilityState === 'hidden') continue;
        notified.add(key);
        localStorage.setItem(key, String(now));
        if (canNotify()) void sendWebNotification(item.title, item.id).catch(() => {
          pushToast({ message: item.title, tone: 'info' });
        });
        else {
          playLifeOsSound('complete', soundRef.current);
          pushToast({ message: item.title, tone: 'info' });
        }
      }
    };
    poll();
    const clock = window.setInterval(poll, 5000);
    window.addEventListener('focus', poll);
    document.addEventListener('visibilitychange', poll);
    return () => {
      clearInterval(clock);
      window.removeEventListener('focus', poll);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [demo, scope, reminders, pushToast]);
  const [notifNow, setNotifNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNotifNow(Date.now());
    const timer = window.setInterval(tick, 30_000);
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  const dueReminders = useMemo(() => buildDueNotifications({
    tasks, events: [...calendarEvents, ...googleEvents], habits, people, debts, transactions, books, flashcards, timer: focusTimer,
  }, notifNow), [tasks, calendarEvents, googleEvents, habits, people, debts, transactions, books, flashcards, focusTimer, notifNow]);
  const notifications: NotificationItem[] = demo ? savedNotifications : dueReminders.slice(0, 35).map(reminder => {
    const id = reminder.id.replace(/[^a-zA-Z0-9_.-]/g, '-').slice(0, 120);
    const saved = savedNotifications.find(item => item.id === id);
    const time = new Date(reminder.at).toLocaleString('ar-EG');
    return {
      id, title: reminder.title, body: reminder.detail ? `${reminder.detail} · ${time}` : time, timeLabel: time,
      sourceApp: reminder.app as AppId, sourceId: reminder.item, category: 'calendar', status: 'upcoming',
      ...saved,
    };
  });

  useEffect(() => {
    if (platform === 'Web' || demo) return;
    const widgets = buildWidgetSummaries({ tasks, calendarEvents: [...calendarEvents, ...googleEvents], habits, paraItems, books, notes, flashcards, people, debts, journalEntries, focusTimer, account });
    void nativeRequest('system.update', { scope, reminders, widgets, ...(platform === 'Android' ? { finance: financeWidgetData(wallets, categoryPriorityOverrides, debts, transactions, debtProfiles) } : {}), theme: settings.theme, tray: settings.linuxTrayEnabled })
      .catch(error => setSync(previous => ({ ...previous, syncError: error.message })));
  }, [scope, demo, reminders, tasks, calendarEvents, googleEvents, habits, people, debts, books, flashcards, focusTimer, paraItems, notes, journalEntries, account, wallets, categoryPriorityOverrides, transactions, debtProfiles, settings.theme, settings.linuxTrayEnabled]);

  const soundRef = useRef(settings.soundEnabled);
  soundRef.current = settings.soundEnabled;

  // Apply the appearance, language, dynamic icon, and accessibility settings to the document.
  useEffect(() => {
    const html = document.documentElement;
    if (settings.theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
    const accent = resolveAccent(settings.accent);
    const accentHex = applyAccentToDocument(accent, settings.customAccentHex);
    html.style.setProperty('--hz-accent-tint', accentHex);
    const lang = settings.language === 'en' ? 'en' : 'ar';
    html.lang = lang;
    html.dir = lang === 'en' ? 'ltr' : 'rtl';
    applyFavicon(accentHex);
    if (platform !== 'Web' && !viewing) {
      void buildAccentIconPngDataUrl(accentHex, 128).then(png => {
        if (png) void nativeRequest('system.icon', { hex: accentHex, png }).catch(() => {});
      });
    }
    if ((platform === 'Linux' || platform === 'Windows') && !viewing) {
      void nativeRequest('system.autostart', {
        enabled: Boolean(settings.desktopAutostart),
        hidden: Boolean(settings.desktopStartHidden),
      }).catch(() => {});
    }
    const appearance = settings.theme + '.' + accent;
    if (!viewing) localStorage.setItem('hz-welcome-appearance', appearance);
    if (!viewing && window.hzGoogle?.cloud) document.cookie = '__Host-hz-appearance=' + appearance + '; Path=/; Secure; SameSite=Lax; Max-Age=31536000';
    html.setAttribute('data-reduced-motion', String(settings.reducedMotion));
    html.setAttribute('data-font-scale', settings.fontScale);
  }, [settings.theme, settings.reducedMotion, settings.fontScale, settings.accent, settings.customAccentHex, settings.language, settings.desktopAutostart, settings.desktopStartHidden, viewing]);

  // Keep URL query params cleanly synced so user has direct links for every variant
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('variant', variant);
    if (variant !== 'compare') {
      url.searchParams.set('app', activeApp);
    } else {
      url.searchParams.delete('app');
    }
    try { window.history.replaceState({}, '', url.toString()); } catch { /* Apps Script iframe */ }
  }, [variant, activeApp]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setQuickAddOpen(true);
      } else if (!isTyping && e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setQuickAddOpen(false);
        setShortcutsOpen(false);
        setAllAppsOpen(false);
        setNotificationsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const markJourney = useCallback((key: keyof JourneyProgress) => {
    setJourneys((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // The persisted deadline is authoritative after app suspension or restart.
  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    if (!focusTimer.running) return;
    const tick = () => setClock(Date.now());
    tick();
    const interval = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', tick); };
  }, [focusTimer.running]);

  const deadline = focusTimer.endsAt;
  useEffect(() => {
    if (!focusTimer.running || !deadline || clock < deadline) return;
    const finished = new Date(deadline);
    const wasFocus = focusTimer.mode === 'focus';
    const nextMode = wasFocus
      ? focusTimer.round % focusTimer.roundsBeforeLongBreak === 0 ? 'long_break' : 'short_break'
      : 'focus';
    const secondsLeft = 60 * (nextMode === 'focus' ? focusTimer.focusMinutes :
      nextMode === 'long_break' ? focusTimer.longBreakMinutes : focusTimer.shortBreakMinutes);
    const id = 'fs-' + deadline;
    if (wasFocus && !focusSessions.some(session => session.id === id)) {
      const session: FocusSessionRecord = {
        id, mode: 'focus', durationMinutes: focusTimer.focusMinutes,
        taskId: focusTimer.selectedTaskId, projectId: focusTimer.selectedProjectId,
        completedAt: finished.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), date: todayIso(finished),
      };
      setFocusSessions(previous => [session, ...previous]);
      if (focusTimer.webhookEnabled && focusTimer.webhookUrl) {
        void sendFocusWebhook(focusTimer.webhookUrl, session).catch(error => pushToast({ tone: 'error', message: error.message }));
      }
      setTasks(previous => previous.map(task => task.id === focusTimer.selectedTaskId
        ? { ...task, completedPomodoros: (task.completedPomodoros ?? 0) + 1 } : task));
    }
    setFocusTimer({
      ...focusTimer, mode: nextMode, secondsLeft, round: focusTimer.round + (wasFocus ? 0 : 1),
      pinnedFullscreen: false, running: focusTimer.autoStartNext, notificationActive: true,
      endsAt: focusTimer.autoStartNext ? Date.now() + secondsLeft * 1000 : undefined,
    });
    playLifeOsSound('pomodoro', soundRef.current);
  }, [clock, deadline, focusSessions, focusTimer, setFocusSessions, setFocusTimer, setTasks]);

  const setVariant = useCallback((v: DesignVariant) => {
    setVariantState(v);
    setAllAppsOpen(false);
    if (v === 'compare') {
      setContextReturnLabel(null);
    }
  }, []);

  const navHistoryRef = useRef<AppId[]>([]);
  const navigateToApp = useCallback(
    (app: AppId, opts?: { focusItemId?: string; fromContext?: string }) => {
      setActiveApp((prev) => {
        if (prev !== app) {
          markJourney('switchApps');
          const history = navHistoryRef.current;
          if (history[history.length - 1] !== prev) {
            history.push(prev);
            if (history.length > 30) history.shift();
          }
        }
        return app;
      });
      if (opts?.focusItemId) {
        setFocusedItemId(opts.focusItemId);
      }
      if (opts?.fromContext) {
        setContextReturnLabel(opts.fromContext);
      } else if (app === 'home') {
        setContextReturnLabel(null);
      }
      setAllAppsOpen(false);
    },
    [markJourney]
  );

  const returnToContext = useCallback(() => {
    setActiveApp('home');
    setContextReturnLabel(null);
  }, []);

  const clearFocusedItem = useCallback(() => setFocusedItemId(null), []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  // Tasks handlers
  const addTask = useCallback(
    (partial: Partial<TaskItem> & { title: string }): TaskItem => {
      const created: TaskItem = {
        id: `task-${crypto.randomUUID()}`,
        title: partial.title.trim(),
        description: partial.description ?? '',
        status: partial.status ?? 'todo',
        priority: partial.priority ?? 'medium',
        tags: partial.tags ?? [],
        subtasks: partial.subtasks ?? [],
        attachments: partial.attachments ?? [],
        startDate: partial.startDate,
        startTime: partial.startTime,
        dueDate: partial.dueDate,
        endTime: partial.endTime,
        durationMinutes: partial.durationMinutes,
        recurrence: partial.recurrence ?? 'none',
        reminder: partial.reminder,
        reminders: partial.reminders,
        projectId: partial.projectId,
        areaId: partial.areaId,
        estimatedPomodoros: partial.estimatedPomodoros ?? 1,
        completedPomodoros: 0,
        createdAt: TODAY_ISO,
      };
      setTasks((prev) => [created, ...prev]);
      markJourney('quickAddTask');
      playLifeOsSound('click', soundRef.current);
      pushToast({ message: `تمت إضافة المهمة: ${created.title}`, tone: 'success' });
      return created;
    },
    [markJourney, pushToast]
  );

  const updateTask = useCallback((id: string, patch: Partial<TaskItem>) => {
    setTasks(previous => {
      const original = previous.find(task => task.id === id && !task.deletedAt);
      if (!original) return previous;
      const edited = { ...original, ...patch };
      const changedStatus = patch.status !== undefined && patch.status !== original.status;
      if (changedStatus) edited.completedAt = edited.status === 'done' ? todayIso() : undefined;
      const next = changedStatus && edited.status === 'done' ? taskSuccessor(edited) : undefined;
      const updated = previous.map(task => task.id === id ? edited : task);
      return next && !previous.some(task => task.id === next.id) ? [next, ...updated] : updated;
    });
  }, []);

  const toggleTaskComplete = useCallback(
    (id: string) => {
      const target = tasks.find((t) => t.id === id);
      if (!target) return;
      const previousStatus = target.status;
      const title = target.title;
      const becameDone = previousStatus !== 'done';
      const successor = becameDone ? taskSuccessor(target) : undefined;
      let added = false;
      setTasks(previous => {
        const updated = previous.map(task => task.id === id ? { ...task, status: becameDone ? 'done' as const : 'todo' as const,
          completedAt: becameDone ? TODAY_ISO : undefined } : task);
        added = Boolean(successor && !previous.some(task => task.id === successor.id));
        return added && successor ? [successor, ...updated] : updated;
      });

      playLifeOsSound(becameDone ? 'complete' : 'undo', soundRef.current);
      pushToast({
        message: becameDone ? `تم إكمال: ${title}` : `تمت إعادة فتح: ${title}`,
        tone: becameDone ? 'success' : 'info',
        undoLabel: 'تراجع',
        onUndo: () => {
          setTasks((prev) =>
            prev.filter(task => !added || task !== successor).map(task => task.id === id ? target : task)
          );
          playLifeOsSound('undo', soundRef.current);
        },
      });
    },
    [tasks, pushToast]
  );

  const softDeleteTask = useCallback(
    (id: string) => {
      let title = '';
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          title = t.title;
          return { ...t, deletedAt: TODAY_ISO };
        })
      );
      pushToast({
        message: `نُقلت إلى السلة: ${title}`,
        tone: 'info',
        undoLabel: 'استعادة',
        onUndo: () => {
          setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, deletedAt: undefined } : t)));
        },
      });
    },
    [pushToast]
  );

  const restoreTask = useCallback(
    (id: string) => {
      setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, deletedAt: undefined } : t)));
      pushToast({ message: 'تمت استعادة المهمة من السلة', tone: 'success' });
    },
    [pushToast]
  );

  // Calendar events
  const addCalendarEvent = useCallback(
    (ev: Omit<CalendarEventItem, 'id'>) => {
      setCalendarEvents((prev) => [...prev, { ...ev, id: `ev-${crypto.randomUUID()}` }]);
      markJourney('calendarSchedule');
      pushToast({ message: `تمت جدولة: ${ev.title}`, tone: 'success' });
    },
    [markJourney, pushToast]
  );

  // PARA handlers
  const addParaItem = useCallback(
    (item: Omit<ParaItem, 'id' | 'updatedAt'>): ParaItem => {
      const created: ParaItem = { ...item, id: `para-${crypto.randomUUID()}`, updatedAt: TODAY_ISO };
      setParaItems((prev) => [created, ...prev]);
      pushToast({ message: `تم إنشاء: ${created.title}`, tone: 'success' });
      return created;
    },
    [pushToast]
  );

  const updateParaItem = useCallback(
    (id: string, patch: Partial<ParaItem>) => {
      setParaItems((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: TODAY_ISO } : p)));
      if (patch.coverImage || patch.coverMode || patch.iconName || patch.color) {
        markJourney('paraCoverPick');
      }
    },
    [markJourney]
  );

  const archiveParaItem = useCallback(
    (id: string) => {
      setParaItems((prev) =>
        prev.map((p) =>
          p.id === id && p.kind !== 'archive'
            ? { ...p, previousKind: p.kind, kind: 'archive', updatedAt: TODAY_ISO }
            : p
        )
      );
      pushToast({
        message: 'تمت الأرشفة مع الاحتفاظ بجميع الروابط والسجل',
        tone: 'info',
        undoLabel: 'استعادة',
        onUndo: () => {
          setParaItems((prev) =>
            prev.map((p) => (p.id === id ? { ...p, kind: p.previousKind ?? 'project' } : p))
          );
        },
      });
    },
    [pushToast]
  );

  const restoreParaItem = useCallback(
    (id: string) => {
      setParaItems((prev) =>
        prev.map((p) => (p.id === id ? { ...p, kind: p.previousKind ?? 'project', updatedAt: TODAY_ISO } : p))
      );
      pushToast({ message: 'تمت استعادة العنصر من Archives', tone: 'success' });
    },
    [pushToast]
  );

  // Habits handlers
  const addHabit = useCallback(
    (h: Omit<HabitItem, 'id' | 'logs'>) => {
      setHabits((prev) => [
        ...prev,
        { ...h, id: `hab-${crypto.randomUUID()}`, createdAt: h.createdAt ?? TODAY_ISO, logs: {} },
      ]);
      pushToast({
        message:
          h.type === 'avoid'
            ? `تمت إضافة عادة المنع «${h.title}» — ستُحسب ملتزمة تلقائيًا كل يوم`
            : `تمت إضافة العادة: ${h.title}`,
        tone: 'success',
      });
    },
    [pushToast]
  );

  const updateHabit = useCallback(
    (habitId: string, patch: Partial<Omit<HabitItem, 'id'>>) => {
      setHabits((prev) => prev.map((h) => (h.id === habitId ? { ...h, ...patch } : h)));
      pushToast({ message: 'تم حفظ تعديلات العادة', tone: 'success' });
    },
    [pushToast]
  );

  const toggleHabitDate = useCallback(
    (habitId: string, dateIso: string, quantityValue?: number) => {
      const target = habits.find((h) => h.id === habitId);
      if (!target) return;
      const habitTitle = target.title;
      const prevVal = target.logs[dateIso];
      const isAvoid = target.type === 'avoid';
      const wasRelapsed = isAvoid && (prevVal === 'relapsed' || prevVal === false);

      setHabits((prev) =>
        prev.map((h) => {
          if (h.id !== habitId) return h;
          const nextLogs = { ...h.logs };
          if (h.type === 'avoid') {
            if (prevVal === 'relapsed' || prevVal === false) {
              // Restore clean status
              nextLogs[dateIso] = true;
            } else {
              // Mark relapse
              nextLogs[dateIso] = 'relapsed';
            }
          } else if (h.type === 'binary') {
            nextLogs[dateIso] = !prevVal;
          } else if (typeof quantityValue === 'number') {
            nextLogs[dateIso] = Math.max(0, quantityValue);
          } else {
            const current = typeof prevVal === 'number' ? prevVal : 0;
            const goal = h.target ?? 1;
            nextLogs[dateIso] = current >= goal ? 0 : goal;
          }
          return { ...h, logs: nextLogs };
        })
      );

      if (dateIso < TODAY_ISO) {
        markJourney('habitPastLog');
      }
      playLifeOsSound(isAvoid && !wasRelapsed ? 'undo' : 'habit', soundRef.current);
      pushToast({
        message: isAvoid
          ? wasRelapsed
            ? `تمت استعادة الالتزام بالمنع في «${habitTitle}» ليوم ${dateIso}`
            : `تم تسجيل انتكاسة في «${habitTitle}» ليوم ${dateIso}`
          : `تم تحديث سجل «${habitTitle}» ليوم ${dateIso}`,
        tone: isAvoid && !wasRelapsed ? 'info' : 'success',
        undoLabel: 'تراجع',
        onUndo: () => {
          setHabits((prev) =>
            prev.map((h) => {
              if (h.id !== habitId) return h;
              const nextLogs = { ...h.logs };
              if (prevVal === undefined) delete nextLogs[dateIso];
              else nextLogs[dateIso] = prevVal;
              return { ...h, logs: nextLogs };
            })
          );
          playLifeOsSound('undo', soundRef.current);
        },
      });
    },
    [habits, markJourney, pushToast]
  );

  const deleteHabit = useCallback((habitId: string) => {
    setHabits((prev) => prev.map((h) => (h.id === habitId ? { ...h, deletedAt: TODAY_ISO } : h)));
  }, []);

  const restoreHabit = useCallback((habitId: string) => {
    setHabits((prev) => prev.map((h) => (h.id === habitId ? { ...h, deletedAt: undefined } : h)));
  }, []);

  // Focus Timer controls
  const startPauseFocus = useCallback(() => {
    setFocusTimer(prev => prev.running
      ? { ...prev, running: false, endsAt: undefined, notificationActive: true, secondsLeft: Math.max(0, Math.ceil(((prev.endsAt ?? Date.now()) - Date.now()) / 1000)) }
      : { ...prev, running: true, notificationActive: true, endsAt: Date.now() + prev.secondsLeft * 1000 });
    markJourney('pomodoroControl');
    playLifeOsSound('click', soundRef.current);
  }, [markJourney]);

  const resetFocus = useCallback(() => {
    setFocusTimer((prev) => {
      const mins =
        prev.mode === 'focus'
          ? prev.focusMinutes
          : prev.mode === 'short_break'
            ? prev.shortBreakMinutes
            : prev.longBreakMinutes;
      return { ...prev, running: false, endsAt: undefined, secondsLeft: mins * 60, notificationActive: false };
    });
    markJourney('pomodoroControl');
  }, [markJourney]);

  const skipFocusPhase = useCallback(() => {
    setFocusTimer((prev) => {
      if (prev.mode === 'focus') {
        const nextIsLong = prev.round % prev.roundsBeforeLongBreak === 0;
        const nextMode = nextIsLong ? 'long_break' : 'short_break';
        return {
          ...prev,
          mode: nextMode,
          secondsLeft: (nextIsLong ? prev.longBreakMinutes : prev.shortBreakMinutes) * 60,
          running: false, endsAt: undefined, pinnedFullscreen: false, notificationActive: prev.running || prev.notificationActive,
        };
      }
      return {
        ...prev,
        mode: 'focus',
        round: prev.round + 1,
        secondsLeft: prev.focusMinutes * 60,
        running: false, endsAt: undefined, pinnedFullscreen: false, notificationActive: prev.running || prev.notificationActive,
      };
    });
    markJourney('pomodoroControl');
  }, [markJourney]);

  const finishFocusEarly = useCallback(() => {
    setFocusTimer((prev) => {
      const remaining = prev.running && prev.endsAt ? Math.ceil((prev.endsAt - Date.now()) / 1000) : prev.secondsLeft;
      const elapsedMins = Math.max(1, Math.round((prev.focusMinutes * 60 - remaining) / 60));
      if (prev.mode === 'focus') {
        const record: FocusSessionRecord = {
          id: `fs-${crypto.randomUUID()}`,
          mode: 'focus',
          durationMinutes: elapsedMins,
          taskId: prev.selectedTaskId,
          projectId: prev.selectedProjectId,
          completedAt: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
          date: TODAY_ISO,
        };
        setFocusSessions((s) => [record, ...s]);
      }
      return { ...prev, running: false, endsAt: undefined, pinnedFullscreen: false, secondsLeft: prev.focusMinutes * 60, mode: 'focus',
        notificationActive: prev.running || prev.notificationActive };
    });
    playLifeOsSound('pomodoro', soundRef.current);
    pushToast({ message: 'تم حفظ جلسة التركيز في السجل', tone: 'success' });
  }, [pushToast]);

  // Library handlers
  const addBook = useCallback(
    (book: Omit<BookItem, 'id'>): BookItem => {
      const created: BookItem = { ...book, id: `book-${crypto.randomUUID()}` };
      setBooks((prev) => [created, ...prev]);
      pushToast({ message: `أُضيف الكتاب إلى المكتبة: ${created.title}`, tone: 'success' });
      return created;
    },
    [pushToast]
  );

  const updateBook = useCallback((id: string, patch: Partial<BookItem>) => {
    setBooks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }, []);

  const addBookHighlight = useCallback(
    (bookId: string, hl: Omit<BookHighlight, 'id' | 'bookId' | 'createdAt'>): BookHighlight => {
      const created: BookHighlight = {
        ...hl,
        id: `hl-${crypto.randomUUID()}`,
        bookId,
        createdAt: TODAY_ISO,
      };
      if (created.attachment?.startsWith(jpegPrefix)) {
        const file = createCropAttachment(created.attachment);
        created.attachment = file.path;
        vault.importFiles([file, encodeRecord('readingNotes', { ...created })]);
      } else {
        setReadingNotes(previous => [created, ...previous]);
      }
      pushToast({ message: 'تم حفظ الاقتباس والتظليل في الكتاب', tone: 'success' });
      return created;
    },
    [pushToast, setReadingNotes, vault]
  );

  const updateBookHighlight = useCallback((bookId: string, id: string, patch: Partial<BookHighlight>) => {
    if (vault.read<BookHighlight>('readingNotes', []).some(item => item.id === id)) {
      setReadingNotes(previous => previous.map(note => note.id === id && note.bookId === bookId ? { ...note, ...patch } : note));
    } else {
      setBooks(previous => previous.map(book => book.id === bookId
        ? { ...book, highlights: book.highlights.map(note => note.id === id ? { ...note, ...patch } : note) }
        : book));
    }
  }, [vault, setReadingNotes, setBooks]);

  const convertHighlightToNote = useCallback(
    (bookId: string, hlId: string) => {
      const book = books.find((b) => b.id === bookId);
      const hl = book?.highlights.find((h) => h.id === hlId);
      if (!book || !hl || hl.convertedToNoteId) return;

      const noteId = `note-${crypto.randomUUID()}`;
      const newNote: KnowledgeNote = {
        id: noteId,
        title: `اقتباس من ${book.title} (ص ${hl.page})`,
        category: 'ملخصات الكتب',
        tags: ['اقتباس', 'قراءة'],
        content: `# اقتباس من ${book.title}\n\n> ${hl.quote}\n\n${hl.note ? `**ملاحظتي:** ${hl.note}` : ''}\n\n- الفصل: ${hl.chapter}\n- الصفحة: ${hl.page}`,
        source: book.title,
        bookId: book.id,
        bookPage: hl.page,
        attachments: hl.attachment ? [hl.attachment] : [],
        pinned: false,
        favorite: false,
        updatedAt: TODAY_ISO,
        revisions: [{ timestamp: 'الآن', summary: 'تحويل تلقائي من قارئ الكتب' }],
      };
      setNotes((prev) => [newNote, ...prev]);
      updateBookHighlight(bookId, hlId, { convertedToNoteId: noteId });
      pushToast({ message: 'تم تحويل الاقتباس إلى ملاحظة في المعرفة', tone: 'success' });
    },
    [books, pushToast, updateBookHighlight]
  );

  const convertHighlightToCard = useCallback(
    (bookId: string, hlId: string) => {
      const book = books.find((b) => b.id === bookId);
      const hl = book?.highlights.find((h) => h.id === hlId);
      if (!book || !hl || hl.convertedToCardId) return;

      const cardId = `fc-${crypto.randomUUID()}`;
      const newCard: FlashcardItem = {
        id: cardId,
        deck: 'مفاهيم الإنتاجية والمعرفة',
        cardType: 'quote',
        front: `ما الفكرة المحورية في «${hl.chapter}» من كتاب ${book.title}؟`,
        back: `${hl.quote}${hl.note ? ` — ${hl.note}` : ''}`,
        sourceTitle: `${book.title} · ص ${hl.page}`,
        sourceBookId: book.id,
        sourceBookPage: hl.page,
        attachment: hl.attachment,
        easeFactor: 2.5,
        intervalDays: 1,
        repetitions: 0,
        dueDate: TODAY_ISO,
      };
      setFlashcards((prev) => [newCard, ...prev]);
      updateBookHighlight(bookId, hlId, { convertedToCardId: cardId });
      pushToast({ message: 'تم تحويل الاقتباس إلى بطاقة مراجعة مستحقة الآن', tone: 'success' });
    },
    [books, markJourney, pushToast]
  );

  // Knowledge & SRS
  const addInboxCapture = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      setInboxCaptures((prev) => [
        { id: `cap-${crypto.randomUUID()}`, text: text.trim(), createdAt: new Date().toISOString(), source: 'صندوق الوارد' },
        ...prev,
      ]);
      pushToast({ message: 'تم التقاط الفكرة في صندوق الوارد', tone: 'success' });
    },
    [pushToast]
  );

  const convertCapture = useCallback(
    (captureId: string, target: 'note' | 'task' | 'project' | 'review' | 'journal' | 'resource', answer?: string) => {
      const cap = vault.read<InboxCaptureItem>('inboxCaptures', []).find(capture => capture.id === captureId && isActiveRecord(capture));
      if (!cap || target === 'review' && !answer?.trim()) return;
      const title = cap.text.split('\n')[0].trim().slice(0, 72);
      if (target === 'note') {
        setNotes(previous => [{
          id: `note-${crypto.randomUUID()}`, title, category: 'أفكار ملتقطة', tags: ['وارد'],
          content: cap.text, attachments: [], pinned: false, favorite: false, updatedAt: TODAY_ISO,
          revisions: [{ timestamp: 'الآن', summary: 'تحويل من صندوق الوارد' }],
        }, ...previous]);
      } else if (target === 'task') {
        addTask({ title, description: cap.text, dueDate: TODAY_ISO, tags: ['وارد'] });
      } else if (target === 'review') {
        setFlashcards(previous => [{
          id: `fc-${crypto.randomUUID()}`, deck: 'صندوق الوارد', cardType: 'concept',
          front: cap.text, back: answer!.trim(), dueDate: TODAY_ISO, easeFactor: 2.5, intervalDays: 1, repetitions: 0,
        }, ...previous]);
      } else if (target === 'journal') {
        setJournalEntries(previous => {
          const entry = previous.find(item => isActiveRecord(item) && item.date === TODAY_ISO && (!item.reviewType || item.reviewType === 'daily'));
          if (entry) return previous.map(item => item.id === entry.id ? { ...item, content: [item.content, cap.text].filter(Boolean).join('\n\n') } : item);
          return [{
            id: `journal-${crypto.randomUUID()}`, date: TODAY_ISO, title: 'تدوينة اليوم', content: cap.text, isDraft: true,
            mood: 'هادئ', energy: 3, gratitude: [], photos: [], reviewType: 'daily',
          }, ...previous];
        });
      } else {
        addParaItem({
          kind: target, title, subtitle: cap.text, coverMode: 'color_icon', color: '#0EA5E9',
          iconName: target === 'project' ? 'Rocket' : 'Folder',
          ...(target === 'project' ? { status: 'active' as const, nextAction: 'تحديد الخطوة الأولى للمشروع' } : {}),
        });
      }
      setInboxCaptures(previous => previous.filter(capture => capture.id !== captureId));
      if (target !== 'task' && target !== 'project' && target !== 'resource') pushToast({ message: 'تم تحويل الملاحظة من صندوق الوارد', tone: 'success' });
    },
    [vault, setInboxCaptures, setNotes, setFlashcards, setJournalEntries, addTask, addParaItem, pushToast]
  );

  const addNote = useCallback(
    (note: Omit<KnowledgeNote, 'id' | 'updatedAt' | 'revisions'>): KnowledgeNote => {
      const created: KnowledgeNote = {
        ...note,
        id: `note-${crypto.randomUUID()}`,
        updatedAt: TODAY_ISO,
        revisions: [{ timestamp: 'الآن', summary: 'إنشاء الملاحظة' }],
      };
      setNotes((prev) => [created, ...prev]);
      pushToast({ message: `تم إنشاء الملاحظة: ${created.title}`, tone: 'success' });
      return created;
    },
    [pushToast]
  );

  const updateNote = useCallback((id: string, patch: Partial<KnowledgeNote>) => {
    setNotes((prev) =>
      prev.map((n) =>
        n.id === id
          ? {
              ...n,
              ...patch,
              updatedAt: TODAY_ISO,
              revisions: [{ timestamp: 'الآن', summary: 'تحديث المحتوى' }, ...n.revisions.slice(0, 4)],
            }
          : n
      )
    );
  }, []);

  const softDeleteNote = useCallback(
    (id: string) => {
      setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, deletedAt: TODAY_ISO } : n)));
      pushToast({
        message: 'نُقلت الملاحظة إلى السلة',
        tone: 'info',
        undoLabel: 'استعادة',
        onUndo: () => setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, deletedAt: undefined } : n))),
      });
    },
    [pushToast]
  );

  const restoreNote = useCallback((id: string) => {
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, deletedAt: undefined } : n)));
  }, []);

  const addFlashcard = useCallback(
    (card: Omit<FlashcardItem, 'id' | 'easeFactor' | 'intervalDays' | 'repetitions' | 'dueDate'>) => {
      setFlashcards((prev) => [
        {
          ...card,
          id: `fc-${crypto.randomUUID()}`,
          easeFactor: 2.5,
          intervalDays: 1,
          repetitions: 0,
          dueDate: TODAY_ISO,
        },
        ...prev,
      ]);
      pushToast({ message: 'تمت إضافة بطاقة مراجعة جديدة', tone: 'success' });
    },
    [pushToast]
  );

  const reviewFlashcard = useCallback(
    (cardId: string, rating: SrsRating) => {
      setFlashcards((prev) =>
        prev.map((c) => (c.id === cardId ? { ...calculateNextSrsReview(c, rating, TODAY_ISO), reviewHistory: [...(c.reviewHistory ?? []), { date: new Date().toISOString(), rating }] } : c))
      );
      playLifeOsSound(rating === 'again' ? 'undo' : 'complete', soundRef.current);
    },
    []
  );

  // Finances
  const toggleWalletInclude = useCallback((walletId: string) => {
    setWallets((prev) =>
      prev.map((w) => (w.id === walletId ? { ...w, includeInTotal: !w.includeInTotal } : w))
    );
  }, []);

  function saveFinanceRecord<T extends { id: string }>(setter: (action: React.SetStateAction<T[]>) => void, prefix: string, value: Omit<T, 'id'>, id?: string) {
    const entity = { ...value, id: id ?? prefix + '-' + crypto.randomUUID() } as T;
    setter(previous => id ? previous.map(item => item.id === id ? { ...item, ...entity } : item) : [...previous, entity]);
  }

  const saveWallet = (value: Omit<WalletItem, 'id'>, id?: string) => {
    if (!id || value.openingBalance === undefined) return saveFinanceRecord(setWallets, 'wal', value, id);
    setWallets(previous => previous.map(item => item.id === id ? { ...item, ...value, balance: item.balance } : item));
  };
  const saveBudget = (value: Omit<BudgetItem, 'id'>, id?: string) => saveFinanceRecord(setBudgets, 'bud', value, id);
  const saveSavingsGoal = (value: Omit<SavingsGoalItem, 'id'>, id?: string) => saveFinanceRecord(setSavingsGoals, 'goal', value, id);
  const saveDebt = (value: DebtTerms, contact: DebtContactInput, id = 'debt-' + crypto.randomUUID()) => {
    const saved = saveDebtContact(vault, contact, { ...value, id })!;
    const personId = debtProfilesFrom(vault.read('preferences', [])).find(profile => profile.id === saved.profileId)?.personId;
    pushPersonToGoogle(personId);
    return saved;
  };
  const addDebtInstallment = (sourceId: string, value: DebtTerms, contact?: DebtContactInput) => {
    const saved = saveAdditionalDebtPlan(vault, sourceId, { ...value, id: 'debt-' + crypto.randomUUID() }, contact);
    if (saved && contact) {
      const personId = debtProfilesFrom(vault.read('preferences', [])).find(profile => profile.id === saved.profileId)?.personId;
      pushPersonToGoogle(personId);
    }
    return saved;
  };
  const saveDebtProfile = (contact: DebtContactInput) => {
    saveDebtContact(vault, contact);
    const profiles = debtProfilesFrom(vault.read('preferences', []));
    const personId = contact.personId
      ?? profiles.find(profile => profile.id === contact.profileId)?.personId
      ?? vault.active<PersonItem>('people').find(person => person.name === contact.details.name)?.id;
    pushPersonToGoogle(personId);
  };

  const addTransaction = useCallback(
    (tx: Omit<TransactionItem, 'id'>, fee?: TransferFee) => {
      const created: TransactionItem = { ...tx, id: `tx-${crypto.randomUUID()}`, createdAt: new Date().toISOString(),
        recurrence: tx.debtId ? 'none' : tx.recurrence };
      if (tx.debtId) {
        const debt = vault.active<DebtItem>('debts').find(item => item.id === tx.debtId);
        const error = debtPaymentError(created, debt, vault.read('transactions', []));
        if (error) return error;
      }
      if (!saveTransactionRecord(vault, created, transferRecords([], created, fee).slice(1))) return;

      if (tx.type === 'transfer') {
        markJourney('walletTransfer');
      }
      playLifeOsSound('complete', soundRef.current);
      pushToast({
        message:
          tx.debtId ? 'اتسجلت الدفعة واتحدّث المتبقي في خطة السداد'
            : tx.type === 'transfer'
            ? 'تم تسجيل التحويل بين المحفظتين دون التأثير على الدخل/المصروف'
            : tx.type === 'income'
              ? 'تم تسجيل الدخل وتحديث رصيد المحفظة'
              : 'تم تسجيل المصروف وتحديث الميزانية',
        tone: 'success',
      });
    },
    [markJourney, pushToast, vault]
  );

  const updateTransaction = useCallback((id: string, patch: Partial<TransactionItem>, fee?: TransferFee | null) => {
    const record = vault.read<TransactionItem>('transactions', []).find(item => item.id === id && !item.deletedAt);
    if (!record) return;
    const next = { ...record, ...patch, id };
    if (next.debtId) {
      next.recurrence = 'none';
      const debt = vault.active<DebtItem>('debts').find(item => item.id === next.debtId);
      if (debt || next.debtId !== record.debtId) {
        const error = debtPaymentError(next, debt, vault.read('transactions', []), record);
        if (error) return error;
      }
    }
    const linked = fee !== undefined ? transferRecords(vault.read('transactions', []), next, fee ?? undefined).slice(1) : [];
    saveTransactionRecord(vault, next, linked);
    pushToast({ message: 'تم تحديث تفاصيل المعاملة', tone: 'success' });
  }, [vault, pushToast]);

  const restoreTransaction = useCallback((id: string) => {
    const record = vault.read<TransactionItem>('transactions', []).find(item => item.id === id && item.deletedAt);
    if (!record) return;
    const linked = vault.read<TransactionItem>('transactions', []).filter(row => row.linkedTransferId === id && row.deletedWithTransfer)
      .map(row => ({ ...row, deletedAt: undefined, deletedWithTransfer: undefined }));
    saveTransactionRecord(vault, { ...record, deletedAt: undefined, deletedWithTransfer: undefined }, linked);
    pushToast({ message: 'تمت استعادة المعاملة وتحديث الرصيد', tone: 'success' });
  }, [vault, pushToast]);

  const deleteTransaction = useCallback((id: string) => {
    const record = vault.read<TransactionItem>('transactions', []).find(item => item.id === id && !item.deletedAt);
    if (!record) return;
    const deletedAt = new Date().toISOString();
    const linked = vault.read<TransactionItem>('transactions', []).filter(row => row.linkedTransferId === id && !row.deletedAt)
      .map(row => ({ ...row, deletedAt, deletedWithTransfer: true }));
    saveTransactionRecord(vault, { ...record, deletedAt }, linked);
    pushToast({ message: 'نُقلت المعاملة إلى السلة', tone: 'info', undoLabel: 'استعادة', onUndo: () => restoreTransaction(id) });
  }, [vault, pushToast, restoreTransaction]);

  const setCategoryDefaultPriority = useCallback(
    (category: string, subCategory: string | undefined, priority: ExpensePriority) => {
      const key = getCategoryPriorityKey(category, subCategory);
      setCategoryPriorityOverrides((prev) => ({ ...prev, [key]: priority }));
      const label = priority === 'essential' ? 'أساسي' : priority === 'leisure' ? 'ترفيهي' : 'عادي';
      pushToast({
        message: `تم تعيين الأولوية الافتراضية لقسم «${subCategory ? `${category} / ${subCategory}` : category}» إلى ${label}`,
        tone: 'success',
      });
    },
    [pushToast]
  );

  useEffect(() => {
    if (demo) return;
    for (const entry of accruedTransactions(storedTransactions, TODAY_ISO)) saveTransactionRecord(vault, entry);
  }, [demo, storedTransactions, vault]);

  // Relationships & Journal
  const logContactToday = useCallback(
    (personId: string, note = 'تواصل سريع والاطمئنان') => {
      setPeople((prev) =>
        prev.map((p) => {
          if (p.id !== personId) return p;
          return {
            ...p,
            lastContactDate: TODAY_ISO,
            nextFollowUpDate: p.nextFollowUpDate ? shiftIsoDate(TODAY_ISO, p.followUpDays ?? 7) : '',
            logs: [{ id: `cl-${crypto.randomUUID()}`, date: TODAY_ISO, note, channel: 'تواصل مباشر' }, ...p.logs],
          };
        })
      );
      playLifeOsSound('habit', soundRef.current);
      pushToast({ message: 'تم تسجيل «تواصلت اليوم»', tone: 'success' });
    },
    [pushToast]
  );

  const updatePerson = useCallback((personId: string, patch: Partial<PersonItem>) => {
    const previous = vault.active<PersonItem>('people').find(person => person.id === personId);
    if (!previous) return;
    const person = { ...previous, ...patch, id: personId };
    saveDebtPlan(vault, undefined, undefined, person);
    const contactChanged = (['name', 'phone', 'phones', 'email', 'emails', 'birthday', 'birthYear', 'googleContactResourceName', 'syncToGoogleContacts'] as const)
      .some(key => key in patch);
    if (contactChanged) pushPersonToGoogle(personId);
  }, [vault, pushPersonToGoogle]);

  const addPerson = useCallback(
    (person: Omit<PersonItem, 'id' | 'logs'>) => {
      const id = `per-${crypto.randomUUID()}`;
      setPeople((prev) => [{ ...person, id, logs: [] }, ...prev]);
      pushToast({ message: `تمت إضافة ${person.name} إلى العلاقات`, tone: 'success' });
      pushPersonToGoogle(id);
      return id;
    },
    [pushToast, pushPersonToGoogle]
  );

  const saveJournalEntry = useCallback(
    (entry: JournalEntry) => {
      setJournalEntries((prev) => {
        const existing = prev.find(j => isActiveRecord(j) && (j.id === entry.id || j.date === entry.date));
        if (existing) return prev.map(j => j.id === existing.id ? { ...entry, id: existing.id } : j);
        const id = prev.some(j => j.id === entry.id) ? `journal-${crypto.randomUUID()}` : entry.id;
        return [{ ...entry, id }, ...prev];
      });
      pushToast({ message: entry.isDraft ? 'تم حفظ المسودة في اليوميات' : 'تم حفظ تدوينة اليوميات', tone: 'success' });
    },
    [pushToast]
  );

  // Notifications
  function saveNotificationStatus(id: string, status: NotificationItem['status'], label?: string) {
    const item = notifications.find(notification => notification.id === id);
    if (!item) return;
    setNotifications(previous => [{ ...item, status, timeLabel: label ?? item.timeLabel }, ...previous.filter(notification => notification.id !== id)]);
  }

  const snoozeNotification = (id: string, label: string) => {
    saveNotificationStatus(id, 'snoozed', 'مؤجل: ' + label);
    pushToast({ message: 'تم تأجيل التنبيه (' + label + ')', tone: 'info' });
  };

  const dismissNotification = (id: string) => saveNotificationStatus(id, 'done');

  useEffect(() => {
    const open = (app: string, item?: string) => {
      if (APP_REGISTRY.some(entry => entry.id === app)) navigateToApp(app as AppId, { focusItemId: item });
    };
    const fromDesktop = (event: Event) => {
      const { app, item } = (event as CustomEvent<{ app: string; item?: string }>).detail;
      open(app, item);
    };
    window.hzOpenItem = open;
    window.addEventListener('hz-open-item', fromDesktop);
    return () => { delete window.hzOpenItem; window.removeEventListener('hz-open-item', fromDesktop); };
  }, [navigateToApp]);

  useEffect(() => {
    window.hzHandleBack = () => {
      const custom = window.hzBackHandlers;
      if (custom?.length) {
        for (let i = custom.length - 1; i >= 0; i--) {
          if (custom[i]?.()) return true;
        }
      }
      if (searchOpen) { setSearchOpen(false); return true; }
      if (quickAddOpen) { setQuickAddOpen(false); return true; }
      if (notificationsOpen) { setNotificationsOpen(false); return true; }
      if (shortcutsOpen) { setShortcutsOpen(false); return true; }
      if (allAppsOpen) { setAllAppsOpen(false); return true; }
      const dialog = document.querySelector('[role="dialog"]');
      if (dialog) {
        const closeBtn = dialog.querySelector<HTMLButtonElement>('button[aria-label*="إغلاق"], button[aria-label*="إلغاء"], button[data-close-dialog]');
        if (closeBtn) { closeBtn.click(); return true; }
        const backdrop = dialog.parentElement;
        if (backdrop && backdrop.classList.contains('fixed')) { backdrop.click(); return true; }
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return true;
      }
      const previous = navHistoryRef.current.pop();
      if (previous && previous !== activeApp) {
        setActiveApp(previous);
        if (previous === 'home') setContextReturnLabel(null);
        return true;
      }
      if (activeApp !== 'home') {
        setActiveApp('home');
        setContextReturnLabel(null);
        return true;
      }
      return false;
    };
    return () => { delete window.hzHandleBack; };
  }, [activeApp, searchOpen, quickAddOpen, notificationsOpen, shortcutsOpen, allAppsOpen]);

  const conflict = vaultState.conflicts[0];
  const syncView: SyncState = {
    ...sync,
    syncError: vaultSaveError ?? sync.syncError,
    pendingCount: account ? vault.pendingFor('drive') : demo ? sync.pendingCount : 0,
    conflictFile: conflict ? {
      path: conflict.local?.path ?? conflict.external?.path ?? conflict.key,
      externalEditor: 'Markdown',
      localSnippet: conflict.local ? (isAttachmentPath(conflict.local.path) ? '(صورة JPEG)' : conflict.local.text) : '(حذف محلي)',
      externalSnippet: conflict.external ? (isAttachmentPath(conflict.external.path) ? '(صورة JPEG)' : conflict.external.text) : '(حذف خارجي)',
    } : demo ? sync.conflictFile : undefined,
  };

  const value: LifeOSContextValue = {
    variant,
    setVariant,
    activeApp,
    navigateToApp,
    contextReturnLabel,
    returnToContext,
    focusedItemId,
    clearFocusedItem,
    searchOpen,
    setSearchOpen,
    quickAddOpen,
    setQuickAddOpen,
    notificationsOpen,
    setNotificationsOpen,
    shortcutsOpen,
    setShortcutsOpen,
    allAppsOpen,
    setAllAppsOpen,
    uiState,
    setUiState,
    settings,
    updateSettings,
    sync: syncView,
    setSync,
    account,
    connectAccount: handleConnectAccount,
    syncNow,
    refreshDevices,
    revokeDevice,
    vault,
    attachFolder,
    reloadFolder,
    tasks,
    addTask,
    updateTask,
    toggleTaskComplete,
    softDeleteTask,
    restoreTask,
    calendarEvents: [...calendarEvents, ...googleEvents],
    addCalendarEvent,
    paraItems,
    addParaItem,
    updateParaItem,
    archiveParaItem,
    restoreParaItem,
    habits,
    addHabit,
    updateHabit,
    toggleHabitDate,
    deleteHabit,
    restoreHabit,
    focusTimer: focusTimer.running && deadline ? { ...focusTimer, secondsLeft: Math.max(0, Math.ceil((deadline - clock) / 1000)) } : focusTimer,
    setFocusTimer,
    focusSessions,
    startPauseFocus,
    resetFocus,
    skipFocusPhase,
    finishFocusEarly,
    books,
    addBook,
    updateBook,
    addBookHighlight,
    updateBookHighlight,
    attachmentUrl,
    convertHighlightToNote,
    convertHighlightToCard,
    inboxCaptures,
    addInboxCapture,
    convertCapture,
    notes,
    addNote,
    updateNote,
    softDeleteNote,
    restoreNote,
    flashcards,
    addFlashcard,
    reviewFlashcard,
    wallets,
    saveWallet,
    saveBudget,
    saveSavingsGoal,
    saveDebt,
    addDebtInstallment,
    saveDebtProfile,
    toggleWalletInclude,
    transactions,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    restoreTransaction,
    categoryPriorityOverrides,
    setCategoryDefaultPriority,
    budgets,
    savingsGoals,
    debts,
    debtProfiles,
    people,
    birthdaySync,
    googleContacts,
    logContactToday,
    updatePerson,
    addPerson,
    journalEntries,
    saveJournalEntry,
    notifications,
    snoozeNotification,
    dismissNotification,
    toasts,
    pushToast,
    dismissToast,
    journeys,
    markJourney,
  };

  return <LifeOSContext.Provider value={value}>{children}</LifeOSContext.Provider>;
}

export function useLifeOS() {
  const ctx = useContext(LifeOSContext);
  if (!ctx) throw new Error('useLifeOS must be used inside LifeOSProvider');
  return ctx;
}
