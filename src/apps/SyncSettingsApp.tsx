import { openNotificationGuide } from '../components/NotificationGuide';
import { NativeUpdateControl } from '../components/NativeUpdateControl';
import { DynamicIcon, HzLogoMark } from '../components/BrandMark';
import { ColorField } from '../components/ColorPicker';
import { OnboardingTour } from '../components/OnboardingTour';
import { APP_REGISTRY, getAppMeta } from '../data/appRegistry';
import type { AppId } from '../types/lifeos';
import { encodeBase64, isAttachmentPath, jpegPrefix } from '../vault/markdown';
import { ACCENTS, resolveAccent, resolveAccentHex, type Accent } from '../data/accents';
import { appDisplayName, appFullTitle, DEFAULT_DOCK_APPS, uiText } from '../i18n';
import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Cloud,
  FileCode2,
  FolderSync,
  Globe,
  HardDrive,
  Laptop,
  LogOut,
  RefreshCw,
  RotateCcw,
  Shield,
  Smartphone,
  Sparkles,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { useLifeOS } from '../store/LifeOSContext';
import { TODAY_ISO } from '../utils/lifeOsLogic';

import { decodeRecord, encodeRecord, indexFiles, sameFile, type VaultFile } from '../vault/markdown';
import { nativeRequest, platform } from '../vault/platform';
import { downloadText } from '../vault/download';
import { trashedRecord, trashRecordTitles, type TrashCollection } from '../vault/vault';
import { FinanceShareDialog } from './FinanceShare';
import { appsScriptWorkspaceUrl, googleTarget, readJournalPhoto, reloadWebSession, relinkWebSession, uploadJournalPhoto, webRpc } from '../vault/google';
import { parseWorkspaceBackup, replaceWorkspacePhotos, workspacePhotoReferences, type BackupPhoto } from '../vault/workspaceBackup';

const collectionApps: Record<ReturnType<typeof decodeRecord>['kind'], AppId> = {
  tasks: 'tasks', calendarEvents: 'calendar', paraItems: 'para', habits: 'habits', focusSessions: 'focus',
  readingNotes: 'library', books: 'library', attachments: 'library', inboxCaptures: 'knowledge', notes: 'knowledge',
  flashcards: 'knowledge', wallets: 'finances', transactions: 'finances', budgets: 'finances', savingsGoals: 'finances',
  debts: 'finances', people: 'relationships', journalEntries: 'journal', notifications: 'settings',
  preferences: 'settings', focusTimer: 'focus',
};
function VaultFileIcon({ file }: { file: VaultFile }) {
  const app = getAppMeta(collectionApps[decodeRecord(file).kind]);
  return <span title={app.nameAr} aria-label={app.nameAr} role="img" className="grid place-items-center size-7 rounded-lg shrink-0"
    style={{ color: app.accent, backgroundColor: app.accent + '23' }}><DynamicIcon name={app.iconName} className="size-4" /></span>;
}
type TrashItem = { file: VaultFile; title: string; record?: ReturnType<typeof trashedRecord> };

export function SyncSettingsApp() {
  const {
    focusedItemId, clearFocusedItem, navigateToApp,
    sync,
    account,
    connectAccount,
    syncNow,
    refreshDevices,
    revokeDevice,
    vault,
    attachFolder,
    reloadFolder,
    settings,
    updateSettings,
    uiState,
    setUiState,
    tasks,
    restoreTask,
    restoreNote,
    habits,
    restoreHabit,
    restoreTransaction,
    deleteTransaction,
    books,
    flashcards,
    pushToast,
  } = useLifeOS();

  const [tab, setTab] = useState<'sync' | 'vault' | 'preferences' | 'updates' | 'widgets' | 'trash'>('sync');
  const [replayTour, setReplayTour] = useState(false);
  const [vaultPathInfo, setVaultPathInfo] = useState<{ path: string; base: string; isCustom: boolean } | null>(null);
  const isDesktop = platform === 'Linux' || platform === 'Windows';
  const hasNativeUpdates = platform === 'Android' || platform === 'Linux' || platform === 'Windows';
  const scopeKey = account ? account.id + (window.hzGoogle?.shared ? ':shared' : '') : 'local';
  React.useEffect(() => {
    if (!isDesktop) return;
    void nativeRequest<{ path: string; base: string; isCustom: boolean }>('vault.path.get', { scope: scopeKey })
      .then(info => { if (info) setVaultPathInfo(info); })
      .catch(() => {});
  }, [isDesktop, scopeKey]);
  const chooseVaultPath = async () => {
    const updated = await nativeRequest<{ path: string; base: string; isCustom: boolean } | null>('vault.path.choose', { scope: scopeKey });
    if (updated) {
      setVaultPathInfo(updated);
      await reloadFolder();
      pushToast({ message: lang === 'en' ? 'Markdown folder updated' : 'تم تحديث مسار ملفات Markdown بنجاح', tone: 'success' });
    }
  };
  const resetVaultPath = async () => {
    const updated = await nativeRequest<{ path: string; base: string; isCustom: boolean }>('vault.path.reset', { scope: scopeKey });
    if (updated) {
      setVaultPathInfo(updated);
      await reloadFolder();
      pushToast({ message: lang === 'en' ? 'Default Markdown folder restored' : 'تمت استعادة مسار الملفات الافتراضي', tone: 'success' });
    }
  };
  const lang = settings.language === 'en' ? 'en' : 'ar';
  const dockSelection: AppId[] = settings.dockApps?.length ? settings.dockApps : DEFAULT_DOCK_APPS;
  const toggleDockApp = (id: AppId) => {
    if (dockSelection.includes(id)) {
      if (dockSelection.length <= 2) return;
      updateSettings({ dockApps: dockSelection.filter(item => item !== id) });
    } else {
      if (dockSelection.length >= 5) return;
      updateSettings({ dockApps: [...dockSelection, id] });
    }
  };
  const moveDockApp = (index: number, delta: -1 | 1) => {
    const next = [...dockSelection];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    updateSettings({ dockApps: next });
  };
  const [debtTrash, setDebtTrash] = useState(false);
  React.useEffect(() => {
    if (focusedItemId !== 'trash-debts') return;
    setDebtTrash(true);
    setTab('trash');
    clearFocusedItem();
  }, [focusedItemId, clearFocusedItem]);
  const [sharing, setSharing] = useState(() => Boolean(window.hzGoogle?.cloud && new URLSearchParams(location.search).has('share')));

  const [selectedPath, setSelectedPath] = useState('');
  const [editor, setEditor] = useState('');
  const [editorBaseline, setEditorBaseline] = useState('');
  const [importPreview, setImportPreview] = useState<VaultFile[]>([]);
  const [importPhotos, setImportPhotos] = useState<BackupPhoto[]>([]);
  const uploadedImportPhotos = React.useRef(new Map<string, string>());
  const [transferring, setTransferring] = useState(false);
  const [busy, setBusy] = useState(false);
  const [activating, setActivating] = useState(false);
  const [sharedActive, setSharedActive] = useState(Boolean(window.hzGoogle?.sharedActive));
  const [legacyRetired, setLegacyRetired] = useState(Boolean(window.hzGoogle?.legacyRetired));
  const [purge, setPurge] = useState<{ items: TrashItem[]; all: boolean }>();
  const snapshot = React.useSyncExternalStore(vault.subscribe, vault.getSnapshot);
  const selectedFile = snapshot.files.find(file => file.path === selectedPath);
  const trashItems = React.useMemo<TrashItem[]>(() => [
    ...snapshot.trash.map(file => ({ file, title: file.path })),
    ...snapshot.files.flatMap(file => {
      const record = trashedRecord(file);
      return record ? [{ file, record, title: `${trashRecordTitles[record.kind]}: ${record.title}` }] : [];
    }),
  ], [snapshot.files, snapshot.trash]);
  const totalTrash = trashItems.length;
  const visibleTrash = debtTrash ? trashItems.filter(item => item.record?.kind === 'debts') : trashItems;
  const restoreRecord: Partial<Record<TrashCollection, (id: string) => void>> = { tasks: restoreTask, notes: restoreNote, habits: restoreHabit, transactions: restoreTransaction };

  async function act(action: () => void | Promise<void>, success?: string) {
    try {
      await action();
      if (success) pushToast({ message: success, tone: 'success' });
    } catch (error) {
      if ((error as Error).name !== 'AbortError') pushToast({ message: (error as Error).message, tone: 'error' });
    }
  }

  const confirmPurge = () => {
    if (!purge) return;
    const { items, all } = purge;
    setPurge(undefined);
    void act(async () => {
      const removed = vault.purgeTrash(items.map(item => item.file));
      if (!removed) throw new Error('العناصر المختارة لم تعد موجودة في السلة');
      await vault.flush();
      void syncNow();
      const message = !all ? 'تم الحذف النهائي من السلة'
        : removed === items.length ? 'تم حذف العناصر المحددة من السلة' : `تم حذف ${removed} من العناصر المحددة من السلة`;
      pushToast({ message, tone: 'success' });
    });
  };

  const selectFile = (file: VaultFile) => { setSelectedPath(file.path); setEditor(file.text); setEditorBaseline(file.text); };
  const resolveConflict = (choice: 'local' | 'external') => {
    const conflict = snapshot.conflicts[0];
    if (!conflict) return;
    void act(() => { vault.resolve(conflict.key, choice); void syncNow(); }, 'تم حفظ النسخة المختارة');
  };
  const handleConnect = () => {
    setBusy(true);
    if (platform !== 'Web') {
      pushToast({ message: 'أكمل الموافقة بحساب Google في المتصفح ثم عُد للتطبيق…', tone: 'info' });
    }
    void act(async () => {
      const ok = await connectAccount();
      if (platform !== 'Web') {
        if (ok) pushToast({ message: 'تم تجديد ربط حساب Google بنجاح.', tone: 'success' });
        else throw new Error('تفويض Google لم يكتمل. تقدر تحاول تاني.');
      }
    }).finally(() => setBusy(false));
  };
  const importFiles = async (files: FileList) => {
    const imported: VaultFile[] = [];
    const photos: BackupPhoto[] = [];
    for (const file of [...files]) {
      const path = 'Attachments/' + file.name;
      if (file.name.endsWith('.jpg') && isAttachmentPath(path)) {
        imported.push({ path, text: encodeBase64(await file.arrayBuffer()) });
        continue;
      }
      if (!file.name.endsWith('.json') && !file.name.endsWith('.md')) continue;
      const text = await file.text();
      if (file.name.endsWith('.json')) {
        const data = parseWorkspaceBackup(text);
        imported.push(...data.files);
        photos.push(...data.photos);
        continue;
      }
      if (!file.name.toLowerCase().endsWith('.md')) continue;
      const entry = { path: file.webkitRelativePath || file.name, text };
      if (/^hz_schema: /m.test(text)) {
        decodeRecord(entry);
        imported.push(entry);
      } else {
        const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(entry.path));
        const id = 'obs-' + Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('').slice(0, 32);
        imported.push(encodeRecord('notes', {
          id, title: file.name.replace(/\.md$/i, ''), category: 'Obsidian', tags: [], attachments: [],
          revisions: [], pinned: false, favorite: false, updatedAt: TODAY_ISO, source: entry.path, content: text,
        }));
      }
    }
    indexFiles(imported);
    if (!imported.length) throw new Error('اختر ملف Markdown أو نسخة احتياطية');
    uploadedImportPhotos.current.clear();
    setImportPreview(imported);
    setImportPhotos(photos);
  };
  const backup = () => downloadText('HZ-Life-OS-' + TODAY_ISO + '.json',
    JSON.stringify({ format: 'hz-markdown-backup-v1', files: snapshot.files }, null, 2), 'application/json');
  const transferBackup = async () => {
    if (!account) throw new Error('اربط حساب Google لتحميل الصور المرفقة');
    const files = snapshot.files;
    const photos: BackupPhoto[] = [];
    const signal = new AbortController().signal;
    for (const [id, label] of workspacePhotoReferences(files)) {
      const blob = await readJournalPhoto(account, id, signal);
      photos.push({ id, label, dataUrl: 'data:' + blob.type + ';base64,' + encodeBase64(await blob.arrayBuffer()) });
    }
    await downloadText('HZ-Life-OS-Transfer-' + TODAY_ISO + '.json',
      JSON.stringify({ format: 'hz-workspace-backup-v2', files, photos }), 'application/json');
  };
  const runTransfer = (action: () => Promise<void>) => {
    setTransferring(true);
    void act(action).finally(() => setTransferring(false));
  };
  const confirmImport = () => runTransfer(async () => {
    const moved = uploadedImportPhotos.current;
    if (importPhotos.length) {
      if (!account) throw new Error('اربط حساب Google قبل استيراد نسخة فيها صور Drive');
      for (const photo of importPhotos) {
        if (!moved.has(photo.id)) moved.set(photo.id, await uploadJournalPhoto(account, photo.label, photo.dataUrl));
      }
    }
    vault.mergeImport(replaceWorkspacePhotos(importPreview, moved));
    moved.clear();
    setImportPreview([]);
    setImportPhotos([]);
    pushToast({ message: 'تم استيراد ملفات Markdown', tone: 'success' });
  });
  const activateShared = () => {
    if (!account) return;
    setActivating(true);
    void act(async () => {
      const [cloudFiles, originalFiles] = await Promise.all([
        googleTarget(account).list(), webRpc<VaultFile[]>('shared.legacy', account.id),
      ]);
      const cloud = indexFiles(cloudFiles);
      const differences = [...indexFiles(originalFiles)].filter(([key, file]) => !sameFile(cloud.get(key), file));
      if (differences.length) throw new Error(`فيه ${differences.length} ملفات مختلفة أو ناقصة من مساحة Apps Script الأصلية. راجعها قبل استخدام المساحة المشتركة على الرابط المعتاد.`);
      await webRpc('shared.activate', account.id);
      setSharedActive(true);
    }, 'رابط Apps Script المعتاد هيفتح مساحة المزامنة المشتركة').finally(() => setActivating(false));
  };
  const retireLegacy = () => {
    if (!account) return;
    setActivating(true);
    void act(async () => {
      const result = await webRpc<{ retired: boolean; verifiedRecords?: number }>('shared.retireLegacy', account.id);
      if (!result.retired) throw new Error('تعذّر نقل مجلد Apps Script القديم للسلة');
      setLegacyRetired(true);
      const message = result.verifiedRecords === undefined ? 'مجلد Apps Script القديم موجود في السلة'
        : `تم التحقق من ${result.verifiedRecords} سجل ونقل المجلد القديم إلى سلة Google Drive`;
      pushToast({ message, tone: 'success' });
    }).finally(() => setActivating(false));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{uiText(lang, 'settingsTitle')}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {uiText(lang, 'settingsSubtitle')}
          </p>
        </div>
        <button type="button" className="rounded-xl border border-slate-500/25 bg-surface px-3 py-2 text-sm font-semibold" onClick={() => setSharing(true)}>
          {lang === 'en' ? 'Share View Link' : 'رابط مشاهدة التطبيقات'}
        </button>
      </div>
      {sharing && <FinanceShareDialog close={() => setSharing(false)} />}
      {replayTour && <OnboardingTour forceOpen onClose={() => setReplayTour(false)} />}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-surface border border-slate-200 dark:border-slate-800 w-fit">
        {([
          ['sync', uiText(lang, 'tabSync')],
          ['vault', uiText(lang, 'tabVault')],
          ['preferences', uiText(lang, 'tabCustomize')],
          ...(hasNativeUpdates ? [['updates', uiText(lang, 'tabUpdates')] as const] : []),
          ['widgets', uiText(lang, 'tabWidgets')],
          ['trash', `${uiText(lang, 'tabTrash')} (${totalTrash})`],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => { setTab(id); setDebtTrash(false); }}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${
              tab === id ? 'bg-sky-600 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB: Dedicated App Updates tab on native platforms */}
      {tab === 'updates' && hasNativeUpdates && (
        <div className="max-w-2xl">
          <NativeUpdateControl account={account?.id} settings />
        </div>
      )}

      {/* TAB 1: Google Link Flow, Status, Offline/Errors/Conflicts & Devices */}
      {tab === 'sync' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-sky-500/15 text-sky-500 flex items-center justify-center">
                  <Cloud className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-base font-bold">
                    {sync.connected
                      ? (lang === 'en' ? `Connected to ${sync.email}` : `مرتبط بـ ${sync.email}`)
                      : (lang === 'en' ? 'Connect workspace to Google' : 'ربط مساحة العمل بحساب Google')}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {lang === 'en'
                      ? `Workspace: ${sync.workspaceName} · Folder: ${sync.driveFolder}`
                      : `المساحة: ${sync.workspaceName} · الوجهة: ${sync.driveFolder}`}
                  </p>
                </div>
              </div>

              {!sync.connected ? (
                <button
                  type="button"
                  onClick={handleConnect} disabled={busy}
                  className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shrink-0"
                >
                  {lang === 'en' ? 'Connect Google Account' : 'ربط حساب Google'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={Boolean(sync.syncing)}
                  onClick={() => void syncNow()}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${sync.syncing ? 'animate-spin' : ''}`} />
                  <span>{sync.syncing ? (lang === 'en' ? 'Syncing...' : 'جارٍ المزامنة...') : (lang === 'en' ? 'Sync Now' : 'مزامنة الآن')}</span>
                </button>
              )}
            </div>

            {/* Live Sync Status Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-subtle border border-slate-200/80 dark:border-slate-800">
                <div className="text-slate-500">{lang === 'en' ? 'Last Synced' : 'آخر نجاح'}</div>
                <div className="font-semibold mt-1">{sync.lastSyncAt}</div>
              </div>
              <div className="p-3 rounded-xl bg-subtle border border-slate-200/80 dark:border-slate-800">
                <div className="text-slate-500">{lang === 'en' ? 'Pending Changes' : 'تعديلات معلّقة'}</div>
                <div className="font-mono-num font-bold text-base mt-0.5">{sync.pendingCount}</div>
              </div>
              <div className="p-3 rounded-xl bg-subtle border border-slate-200/80 dark:border-slate-800">
                <div className="text-slate-500">{lang === 'en' ? 'Network Status' : 'وضع الشبكة'}</div>
                <div className="font-semibold mt-1">{sync.offline ? (lang === 'en' ? 'Offline (Local)' : 'أوفلاين محلي') : (lang === 'en' ? 'Online' : 'متصل')}</div>
              </div>
            </div>

            {sync.syncError && (
              <div role="alert" className="p-3 rounded-xl border border-rose-500/35 bg-rose-500/10 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-200">
                <span>{sync.syncError}</span>
                {sync.syncErrorAction === 'reload' && (
                  <button
                    type="button"
                    onClick={reloadWebSession}
                    className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold shrink-0"
                  >
                    تحديث الجلسة
                  </button>
                )}
                {sync.syncErrorAction === 'relink' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={platform === 'Web' ? relinkWebSession : handleConnect}
                    className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-semibold shrink-0"
                  >
                    {busy ? 'جارٍ التجديد…' : 'تجديد الربط'}
                  </button>
                )}
              </div>
            )}

            {/* Conflict Resolution Preview */}
            {sync.conflictFile && (
              <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/8 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4" />
                  <span>تعارض تعديل مكتشف في {sync.conflictFile.path} ({sync.conflictFile.externalEditor})</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] font-mono">
                  <div className="p-2.5 rounded-lg bg-surface dark:bg-inset border border-slate-200 dark:border-slate-800 whitespace-pre-wrap">
                    <div className="font-sans font-semibold text-sky-500 mb-1">النسخة المحلية:</div>
                    {sync.conflictFile.localSnippet}
                  </div>
                  <div className="p-2.5 rounded-lg bg-surface dark:bg-inset border border-slate-200 dark:border-slate-800 whitespace-pre-wrap">
                    <div className="font-sans font-semibold text-violet-400 mb-1">النسخة الخارجية:</div>
                    {sync.conflictFile.externalSnippet}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => resolveConflict('external')}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-semibold"
                  >
                    اعتماد التعديل الخارجي
                  </button>
                  <button
                    type="button"
                    onClick={() => resolveConflict('local')}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium"
                  >
                    الإبقاء على النسخة المحلية
                  </button>
                </div>
              </div>
            )}

            {/* Separate Non-Daily Recovery / Re-link Controls */}
            <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-500">مسارات الصيانة المنفصلة عن الاستخدام اليومي:</span>
              <div className="flex flex-wrap gap-2">
                {appsScriptWorkspaceUrl('connect') ? (
                  <a href={appsScriptWorkspaceUrl('connect')} target="_top"
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
                    {window.hzGoogle?.shared ? 'تجديد ربط المساحة المشتركة' : 'ربط نفس مساحة Cloud Run'}
                  </a>
                ) : <button
                  type="button"
                  onClick={handleConnect} disabled={busy}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-muted dark:hover:bg-strong"
                >
                  {account ? (sync.syncErrorAction === 'relink' ? 'تجديد ربط حساب Google' : 'تغيير حساب Google') : 'ربط حساب Google'}
                </button>}
                {window.hzGoogle?.shared && !sharedActive && (
                  <button type="button" disabled={activating || sync.pendingCount > 0} onClick={activateShared}
                    className="px-3 py-1.5 rounded-lg border border-emerald-500">
                    استخدم المساحة المشتركة على الرابط المعتاد
                  </button>
                )}
                {window.hzGoogle?.shared && !legacyRetired && <>
                  <a href={appsScriptWorkspaceUrl('legacy')} target="_top"
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
                    فتح مساحة Apps Script الأصلية
                  </a>
                  {sharedActive && <button type="button" disabled={activating || sync.pendingCount > 0} onClick={retireLegacy}
                    className="px-3 py-1.5 rounded-lg border border-rose-500/50 text-rose-600 dark:text-rose-400">
                    نقل مجلد Apps Script القديم إلى سلة Drive
                  </button>}
                </>}
                <button
                  type="button"
                  onClick={() => void act(backup)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-muted dark:hover:bg-strong"
                >
                  تنزيل نسخة احتياطية
                </button>
                {account && <button type="button" disabled={transferring} onClick={() => runTransfer(transferBackup)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-muted dark:hover:bg-strong">
                  تنزيل نسخة نقل تشمل صور اليوميات
                </button>}
              </div>
            </div>
          </section>

          {/* Connected Devices (Web / Apps Script / Linux / Windows / Android) */}
          <aside className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold">{uiText(lang, 'authorizedDevices')}</h2>
              {account && (
                <button
                  type="button"
                  onClick={() => void act(refreshDevices, lang === 'en' ? 'Devices list refreshed' : 'تم تحديث قائمة الأجهزة')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{uiText(lang, 'refreshDevices')}</span>
                </button>
              )}
            </div>
            <div className="space-y-2.5">
              {sync.devices.length === 0 && (
                <p className="text-xs text-slate-500">
                  {account ? `${uiText(lang, 'currentDevice')} · ${platform}` : `مساحة محلية · ${platform}`}
                </p>
              )}
              {sync.devices.map((dev) => (
                <div
                  key={dev.id}
                  className="p-3 rounded-xl bg-subtle border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {dev.platform === 'Android' ? (
                      <Smartphone className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : dev.platform === 'Web' || dev.platform === 'Apps Script' ? (
                      <Globe className="w-4 h-4 text-violet-500 shrink-0" />
                    ) : (
                      <Laptop className="w-4 h-4 text-sky-500 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold flex items-center gap-1.5 flex-wrap">
                        <span className="truncate">{dev.name}</span>
                        {dev.current && (
                          <span className="rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400 px-1.5 py-0.5 text-[10px] font-bold">
                            {uiText(lang, 'currentDevice')}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{dev.platform} · {dev.lastSeen}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-emerald-500 font-semibold hidden sm:inline">{uiText(lang, 'authorized')}</span>
                    {account && (
                      <button
                        type="button"
                        onClick={() => void act(() => revokeDevice(dev.id), lang === 'en' ? 'Session revoked' : 'تم إنهاء جلسة الجهاز')}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 px-2 py-1 text-[11px] font-semibold transition"
                      >
                        <LogOut className="w-3 h-3" />
                        <span>{uiText(lang, 'revokeSession')}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}

      {tab === 'vault' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <FolderSync className="w-5 h-5 text-violet-400" />
              <div>
                <h2 className="text-sm font-bold">{lang === 'en' ? 'Local & Cloud Markdown Files' : 'ملفات Markdown المحلية والسحابية'}</h2>
                <p className="text-xs text-slate-500">{lang === 'en' ? `${snapshot.files.length} files` : `${snapshot.files.length} ملفات`}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="px-3 py-2 rounded-xl bg-sky-600 text-white text-xs" onClick={() => void act(attachFolder)}>
                {platform === 'Web' ? (lang === 'en' ? 'Select Markdown Folder' : 'اختيار مجلد Markdown') : (lang === 'en' ? 'Open Markdown Folder' : 'فتح مجلد Markdown')}
              </button>
              <button className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs" onClick={() => void act(reloadFolder, lang === 'en' ? 'Markdown files reloaded' : 'تمت مراجعة ملفات Markdown')}>
                {lang === 'en' ? 'Reload External Changes' : 'إعادة قراءة بعد تعديل خارجي / AI'}
              </button>
              <label className="px-3 py-2 rounded-xl border border-violet-500/40 text-violet-500 text-xs cursor-pointer">
                {lang === 'en' ? 'Import Files or Backup' : 'استيراد ملفات أو استعادة نسخة'}
                <input type="file" accept=".md,.jpg,.json" multiple disabled={transferring} className="sr-only" onChange={event => {
                  const files = event.currentTarget.files;
                  if (files?.length) void act(() => importFiles(files));
                }} />
              </label>
              <label className="px-3 py-2 rounded-xl border border-violet-500/40 text-violet-500 text-xs cursor-pointer">
                {uiText(lang, 'markdownFolderPreview')}
                <input type="file" multiple {...{ webkitdirectory: '' }} disabled={transferring} className="sr-only" onChange={event => {
                  const files = event.currentTarget.files;
                  if (files?.length) void act(() => importFiles(files));
                }} />
              </label>
            </div>
            {importPreview.length > 0 && (
              <div className="rounded-xl bg-violet-500/10 border border-violet-500/30 p-3 text-xs space-y-2">
                <p>{importPreview.length} ملفات جاهزة للاستيراد. المعرفات الموجودة ستحتفظ بنسختيها عند اختلاف المحتوى.</p>
                {importPhotos.length > 0 && <p>تُرفع {importPhotos.length} من الصور المرفقة إلى Drive الخاص بالحساب النشط.</p>}
                <button className="px-3 py-2 rounded-lg bg-violet-600 text-white" disabled={transferring} onClick={confirmImport}>تأكيد الاستيراد</button>
              </div>
            )}
            <div className="space-y-1.5 max-h-[26rem] overflow-auto">
              {snapshot.files.filter(file => !trashedRecord(file)).map(file => (
                <button key={file.path} type="button" dir="ltr" onClick={() => selectFile(file)}
                  className={`w-full p-3 rounded-xl border text-left font-mono text-xs flex items-center justify-between ${selectedPath === file.path ? 'border-sky-500 bg-sky-500/10' : 'border-slate-200 dark:border-slate-800'}`}>
                  <span className="truncate">{file.path}</span><VaultFileIcon file={file} />
                </button>
              ))}
            </div>
          </section>
          <section className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#0B1222] text-slate-200 p-5 space-y-3">
            <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-400">
              <span dir="ltr">{selectedFile?.path}</span><span>صيغة Markdown + YAML Frontmatter</span>
            </div>
            {selectedFile ? (
              <>
                {isAttachmentPath(selectedFile.path)
                  ? <img src={jpegPrefix + selectedFile.text} alt="معاينة القصاصة" className="max-h-80 rounded-lg mx-auto" />
                  : <textarea dir="auto" aria-label="تحرير ملف Markdown" className="w-full min-h-72 p-4 rounded-xl bg-[#070B15] border border-slate-800 text-xs font-mono" value={editor}
                      onChange={event => setEditor(event.target.value)} />}
                <div className="flex flex-wrap gap-2">
                  {!isAttachmentPath(selectedFile.path) && <button className="px-3 py-2 rounded-lg bg-sky-600 text-white text-xs"
                    onClick={() => void act(() => { vault.editFile(selectedFile.path, editor, editorBaseline); setEditorBaseline(editor); }, 'تم حفظ الملف')}>حفظ Markdown</button>}
                  <button className="px-3 py-2 rounded-lg border border-slate-700 text-xs"
                    onClick={() => void act(() => downloadText(selectedFile.path.split('/').at(-1)!, selectedFile.text, isAttachmentPath(selectedFile.path) ? 'image/jpeg' : 'text/markdown'))}>تنزيل الملف</button>
                  <button className="px-3 py-2 rounded-lg border border-slate-700 text-xs"
                    onClick={() => void act(() => {
                      const { kind, record } = decodeRecord(selectedFile);
                      if (kind === 'transactions') deleteTransaction(record.id);
                      else if (Object.hasOwn(trashRecordTitles, kind)) vault.trashRecord(kind as TrashCollection, record.id);
                      else vault.deleteFile(selectedFile.path);
                      setSelectedPath('');
                    }, 'تم نقل الملف إلى السلة')}>إلى السلة</button>
                </div>
              </>
            ) : <p className="text-xs text-slate-400">اختر ملفًا لتحريره أو أنشئ سجلًا من أي وحدة.</p>}
          </section>
        </div>
      )}

      {/* TAB 3: Appearance, Font, Sound, Reduced Motion, Privacy & System States Preview */}
      {tab === 'preferences' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-4">
            <h2 className="text-sm font-bold">{lang === 'en' ? 'Identity, Appearance & Accessibility' : 'الهوية، المظهر وإمكانية الوصول'}</h2>

            <fieldset className="space-y-3 py-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <legend className="text-xs font-semibold">{uiText(lang, 'accentTitle')}</legend>
                <HzLogoMark className="w-7 h-7 shrink-0" />
              </div>
              <div className="grid grid-cols-2 min-[390px]:grid-cols-3 xl:grid-cols-4 gap-2">
                {(Object.entries(ACCENTS) as [Accent, (typeof ACCENTS)[Accent]][]).map(([value, option]) => {
                  const selected = resolveAccent(settings.accent) === value;
                  const swatch = value === 'custom' ? resolveAccentHex('custom', settings.customAccentHex) : option.swatch;
                  return <label key={value} className={`flex gap-2 items-center px-2 py-2 rounded-lg border cursor-pointer text-xs has-focus-visible:ring-2 has-focus-visible:ring-sky-500 ${selected ? 'border-sky-500 bg-sky-500/10 font-semibold' : 'border-slate-200 dark:border-slate-700'}`}>
                    <input type="radio" name="accent" value={value} checked={selected} onChange={() => updateSettings({ accent: value })}
                      className="sr-only" />
                    <span aria-hidden="true" className="size-3.5 rounded-full shrink-0 border border-black/10 dark:border-white/20" style={{ backgroundColor: swatch }} />
                    <span>{lang === 'en' ? option.labelEn : option.label}</span>
                  </label>;
                })}
              </div>
              {resolveAccent(settings.accent) === 'custom' && (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-subtle border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs">
                  <span className="font-medium">{uiText(lang, 'customColorLabel')}</span>
                  <ColorField
                    aria-label={uiText(lang, 'customColorLabel')}
                    className="w-20 cursor-pointer"
                    value={resolveAccentHex('custom', settings.customAccentHex)}
                    onValueChange={hex => updateSettings({ accent: 'custom', customAccentHex: hex })}
                  />
                </div>
              )}
            </fieldset>

            {/* Language Switcher */}
            <div className="flex items-center justify-between text-xs py-2 border-b border-slate-100 dark:border-slate-800 gap-3">
              <div>
                <div className="font-semibold">{uiText(lang, 'languageTitle')}</div>
                <div className="text-slate-500 dark:text-slate-400">{uiText(lang, 'languageDesc')}</div>
              </div>
              <div className="flex gap-1 p-1 rounded-lg bg-muted shrink-0">
                <button
                  type="button"
                  aria-pressed={lang === 'ar'}
                  onClick={() => updateSettings({ language: 'ar' })}
                  className={`px-3 py-1 rounded ${lang === 'ar' ? 'bg-sky-600 text-white font-semibold' : ''}`}
                >
                  العربية
                </button>
                <button
                  type="button"
                  aria-pressed={lang === 'en'}
                  onClick={() => updateSettings({ language: 'en' })}
                  className={`px-3 py-1 rounded ${lang === 'en' ? 'bg-sky-600 text-white font-semibold' : ''}`}
                >
                  English
                </button>
              </div>
            </div>

            {/* Bottom Bar Customization & Reordering */}
            <div className="space-y-3 py-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold">{uiText(lang, 'dockTitle')}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{uiText(lang, 'dockDesc')}</div>
                </div>
                <button
                  type="button"
                  onClick={() => updateSettings({ dockApps: DEFAULT_DOCK_APPS })}
                  className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 underline shrink-0"
                >
                  {uiText(lang, 'dockReset')}
                </button>
              </div>
              <div className="space-y-1.5">
                {dockSelection.map((appId, idx) => {
                  const meta = getAppMeta(appId);
                  return (
                    <div key={appId} className="flex items-center justify-between gap-2 rounded-xl bg-subtle border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span style={{ color: meta.accent }}>
                          <DynamicIcon name={meta.iconName} className="w-4 h-4" />
                        </span>
                        <span className="font-semibold truncate">{appFullTitle(meta, lang)}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          aria-label="تحريك لأعلى"
                          onClick={() => moveDockApp(idx, -1)}
                          className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === dockSelection.length - 1}
                          aria-label="تحريك لأسفل"
                          onClick={() => moveDockApp(idx, 1)}
                          className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={dockSelection.length <= 2}
                          aria-label="إزالة من الشريط"
                          onClick={() => toggleDockApp(appId)}
                          className="p-1 rounded border border-rose-500/30 text-rose-500 disabled:opacity-30"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              {dockSelection.length < 5 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {APP_REGISTRY.filter(a => !dockSelection.includes(a.id)).map(app => (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => toggleDockApp(app.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 hover:border-sky-500 text-[11px]"
                    >
                      <span style={{ color: app.accent }}>
                        <DynamicIcon name={app.iconName} className="w-3.5 h-3.5" />
                      </span>
                      <span>+ {appDisplayName(app, lang)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Desktop Autostart, Background Mode & Custom Local Markdown Path */}
            {isDesktop && (
              <div className="space-y-3 py-2 border-b border-slate-100 dark:border-slate-800">
                <div className="text-xs font-bold">{lang === 'en' ? 'Desktop Startup & Local Markdown Path' : 'تشغيل سطح المكتب ومسار ملفات Markdown'}</div>
                <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
                  <div>
                    <div className="font-semibold">{lang === 'en' ? 'Launch automatically on system startup' : 'تشغيل تلقائي عند فتح النظام'}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'en' ? 'Start HZ Life OS automatically when you sign in to your computer' : 'يبدأ التطبيق تلقائيًا مع تشغيل الجهاز لتبقى التذكيرات والمزامنة جاهزة'}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(settings.desktopAutostart)}
                    onChange={e => updateSettings({ desktopAutostart: e.target.checked })}
                    className="size-4 accent-sky-600"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
                  <div>
                    <div className="font-semibold">{lang === 'en' ? 'Start minimized in background (System Tray)' : 'البدء في الخلفية (System Tray)'}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'en' ? 'Run quietly in the tray when launching automatically' : 'يفتح في منطقة الإشعارات بالخلفية بدون فتح النافذة'}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(settings.desktopStartHidden)}
                    onChange={e => updateSettings({ desktopStartHidden: e.target.checked, linuxTrayEnabled: true })}
                    className="size-4 accent-sky-600"
                  />
                </label>

                <div className="rounded-xl bg-subtle border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{lang === 'en' ? 'Local Markdown Folder' : 'مسار ملفات Markdown المحلية'}</span>
                    {vaultPathInfo?.isCustom && (
                      <button type="button" onClick={() => void act(resetVaultPath)} className="text-[11px] text-sky-600 dark:text-sky-400 underline">
                        {lang === 'en' ? 'Reset Default' : 'استعادة الافتراضي'}
                      </button>
                    )}
                  </div>
                  <div dir="ltr" className="font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all bg-inset rounded-lg px-2.5 py-1.5 border border-slate-200/70 dark:border-slate-800">
                    {vaultPathInfo?.path ?? '~/Documents/HZ Life OS'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void act(chooseVaultPath)}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold"
                    >
                      {lang === 'en' ? 'Change Folder' : 'تغيير مسار الملفات'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void act(attachFolder)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold"
                    >
                      {lang === 'en' ? 'Open Folder' : 'فتح المجلد'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Replay Onboarding Tour */}
            <div className="flex items-center justify-between text-xs py-2 border-b border-slate-100 dark:border-slate-800 gap-2">
              <div>
                <div className="font-semibold">{lang === 'en' ? 'Guided Tour' : 'الجولة الإرشادية السريعة'}</div>
                <div className="text-slate-500 dark:text-slate-400">
                  {lang === 'en' ? 'Replay the welcome customization and all-apps guide' : 'أعد عرض جولة التخصيص وشرح كل التطبيقات'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReplayTour(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400 font-semibold shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{lang === 'en' ? 'Start Tour' : 'بدء الجولة'}</span>
              </button>
            </div>


            <div className="flex items-center justify-between text-xs py-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="font-semibold">{lang === 'en' ? 'Theme' : 'المظهر'}</div>
                <div className="text-slate-500 dark:text-slate-400">
                  {lang === 'en' ? 'Adapts surface and card colors to your selected mode' : 'يتدرّج لون الخلفية والبطاقات حسب الوضع المختار'}
                </div>
              </div>
              <div className="flex gap-1 p-1 rounded-lg bg-muted">
                <button
                  type="button"
                  aria-pressed={settings.theme === 'dark'}
                  onClick={() => updateSettings({ theme: 'dark' })}
                  className={`px-3 py-1 rounded ${settings.theme === 'dark' ? 'bg-sky-600 text-white font-semibold' : ''}`}
                >
                  {lang === 'en' ? 'Dark' : 'داكن'}
                </button>
                <button
                  type="button"
                  aria-pressed={settings.theme === 'light'}
                  onClick={() => updateSettings({ theme: 'light' })}
                  className={`px-3 py-1 rounded ${settings.theme === 'light' ? 'bg-sky-600 text-white font-semibold' : ''}`}
                >
                  {lang === 'en' ? 'Light' : 'فاتح'}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs py-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="font-semibold">{lang === 'en' ? 'Font Size' : 'حجم الخط'}</div>
                <div className="text-slate-500">{lang === 'en' ? 'Comfortable scaling across Desktop & Mobile' : 'تكييف مريح للويب ولينكس وأندرويد'}</div>
              </div>
              <div className="flex gap-1 p-1 rounded-lg bg-muted">
                {([
                  ['small', lang === 'en' ? 'Compact' : 'مضغوط'],
                  ['normal', lang === 'en' ? 'Default' : 'قياسي'],
                  ['large', lang === 'en' ? 'Large' : 'مريح'],
                ] as const).map(([sc, label]) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => updateSettings({ fontScale: sc })}
                    className={`px-2.5 py-1 rounded ${settings.fontScale === sc ? 'bg-sky-600 text-white font-semibold' : ''}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {[
              {
                label: lang === 'en' ? 'Reduced Motion' : 'تقليل الحركة (Reduced Motion)',
                desc: lang === 'en' ? 'Disable fast transitions and animations for a calmer feel' : 'تعطيل الانتقالات السريعة والحركات لتجربة هادئة',
                val: settings.reducedMotion,
                toggle: () => updateSettings({ reducedMotion: !settings.reducedMotion }),
              },
              {
                label: lang === 'en' ? 'Interactive Sounds' : 'أصوات HZ Life OS التفاعلية',
                desc: lang === 'en' ? 'Subtle tones when completing tasks, habits & Pomodoro' : 'نغمة خفيفة عند إكمال المهام والعادات وانتهاء التركيز',
                val: settings.soundEnabled,
                toggle: () => updateSettings({ soundEnabled: !settings.soundEnabled }),
              },
              {
                label: lang === 'en' ? 'Hide Finances & Private Data by Default' : 'إخفاء الماليات والمعلومات الخاصة افتراضيًا',
                desc: lang === 'en' ? 'Masks amounts on Home, widgets & notifications until revealed' : 'تُخفى الأرقام في الرئيسية والويدجت والإشعارات حتى تضغط إظهار',
                val: settings.privacyHidden,
                toggle: () => updateSettings({ privacyHidden: !settings.privacyHidden }),
              },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-3 text-xs py-2 border-b border-slate-100 dark:border-slate-800 last:border-0"
              >
                <div>
                  <div className="font-semibold">{row.label}</div>
                  <div className="text-slate-500">{row.desc}</div>
                </div>
                <button
                  type="button"
                  onClick={row.toggle}
                  className={`px-3 py-1.5 rounded-lg font-semibold shrink-0 ${
                    row.val ? 'bg-sky-600 text-white' : 'bg-strong text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {row.val ? (lang === 'en' ? 'On' : 'مفعّل') : (lang === 'en' ? 'Off' : 'مغلق')}
                </button>
              </div>
            ))}
          </section>

          {/* System States Tester (Loading, Offline, Error) */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-4">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Shield className="w-4 h-4 text-sky-500" />
              <span>{lang === 'en' ? 'System States Preview (Loading, Offline, Error)' : 'معاينة حالات النظام (التحميل، عدم الاتصال، الخطأ)'}</span>
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              {lang === 'en'
                ? 'Preview how HZ Life OS visually handles loading skeletons, offline mode, or sync errors.'
                : 'جرّب كيف يتعامل HZ Life OS بصريًا مع حالات التحميل أو انقطاع الشبكة أو أخطاء المزامنة في أي نسخة تصميم.'}
            </p>
            <button type="button" className="px-3 py-2 rounded-lg bg-sky-600 text-white text-xs" onClick={openNotificationGuide}>
              {lang === 'en' ? 'Notification Settings' : 'إعداد الإشعارات'}
            </button>
            {platform === 'Linux' && <label className="flex gap-2 text-xs"><input type="checkbox" checked={settings.linuxTrayEnabled}
              onChange={event => updateSettings({ linuxTrayEnabled: event.target.checked })} /> {lang === 'en' ? 'Keep syncing and sending reminders from System Tray after closing window' : 'تابع المزامنة والتنبيهات من Tray عند إغلاق النافذة'}</label>}
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {([
                ['normal', lang === 'en' ? 'Normal State' : 'الحالة الطبيعية', CheckCircle2],
                ['loading', lang === 'en' ? 'Loading (Skeleton)' : 'حالة التحميل (Skeleton)', HardDrive],
                ['offline', lang === 'en' ? 'Offline State' : 'حالة عدم الاتصال (Offline)', WifiOff],
                ['error', lang === 'en' ? 'Network Error' : 'حالة خطأ الشبكة', AlertTriangle],
              ] as const).map(([stateKey, label, Icon]) => (
                <button
                  key={stateKey}
                  type="button"
                  onClick={() => setUiState(stateKey)}
                  className={`p-3 rounded-xl border text-right flex items-center gap-2 font-semibold ${
                    uiState === stateKey
                      ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                      : 'border-slate-200 dark:border-slate-800 bg-subtle'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: Native-Styled Android Home Screen Widgets Showcase */}
      {tab === 'widgets' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">نماذج Android Widgets — نفس هوية HZ Life OS</h2>
              <p className="text-xs text-slate-500">
                تحترم إعداد الخصوصية افتراضيًا (الأرقام المالية والتفاصيل الخاصة مخفية تلقائيًا على الشاشة الرئيسية للهاتف)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* Widget 1: Tasks */}
            <div className="rounded-3xl bg-[#0F172A] text-white border border-slate-700/80 p-4 space-y-3 shadow-xl">
              <div className="flex items-center justify-between text-xs text-sky-400 font-semibold">
                <span>HZ · مهام اليوم</span>
                <span className="font-mono-num">{tasks.filter((t) => !t.deletedAt && t.dueDate === TODAY_ISO).length}</span>
              </div>
              <div className="space-y-2 text-xs">
                {tasks
                  .filter((t) => !t.deletedAt && t.dueDate === TODAY_ISO)
                  .slice(0, 3)
                  .map((t) => (
                    <div key={t.id} className="flex items-center gap-2">
                      <span className={`w-3.5 h-3.5 rounded-full border ${t.status === 'done' ? 'bg-emerald-500 border-emerald-500' : 'border-sky-400'}`} />
                      <span className={`truncate ${t.status === 'done' ? 'line-through text-slate-400' : ''}`}>{t.title}</span>
                    </div>
                  ))}
              </div>
            </div>

            {/* Widget 2: Habits */}
            <div className="rounded-3xl bg-[#0F172A] text-white border border-slate-700/80 p-4 space-y-3 shadow-xl">
              <div className="text-xs text-emerald-400 font-semibold">HZ · عادات اليوم</div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {habits.slice(0, 4).map((h) => (
                  <div key={h.id} className="p-2 rounded-xl text-white font-medium truncate" style={{ backgroundColor: `${h.color}cc` }}>
                    {h.title}
                  </div>
                ))}
              </div>
            </div>

            {/* Widget 3: Focus Pomodoro */}
            <div className="rounded-3xl bg-gradient-to-br from-[#0F172A] to-[#1E1B4B] text-white border border-violet-500/30 p-4 flex flex-col justify-between shadow-xl">
              <div className="text-xs text-violet-300 font-semibold">HZ · التركيز</div>
              <div className="text-3xl font-bold font-mono-num my-2">25:00</div>
              <div className="text-[11px] text-slate-300">جلسة تركيز · اضغط للبدء الفوري</div>
            </div>

            {/* Widget 4: Reading */}
            <div className="rounded-3xl bg-[#0F172A] text-white border border-slate-700/80 p-4 space-y-2 shadow-xl">
              <div className="text-xs text-sky-400 font-semibold">HZ · القراءة الحالية</div>
              <div className="text-sm font-bold truncate">{books[0]?.title}</div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-sky-400"
                  style={{ width: `${Math.round(((books[0]?.currentPage ?? 0) / (books[0]?.totalPages ?? 1)) * 100)}%` }}
                />
              </div>
              <div className="text-[11px] font-mono-num text-slate-400">
                ص {books[0]?.currentPage} / {books[0]?.totalPages}
              </div>
            </div>

            {/* Widget 5: SRS Review */}
            <div className="rounded-3xl bg-[#0F172A] text-white border border-slate-700/80 p-4 space-y-2 shadow-xl">
              <div className="text-xs text-purple-400 font-semibold">HZ · المراجعة المتباعدة</div>
              <div className="text-2xl font-bold font-mono-num">
                {flashcards.filter((c) => c.dueDate <= TODAY_ISO).length} بطاقات مستحقة
              </div>
              <div className="text-[11px] text-slate-400">German B1 واقتباسات الكتب</div>
            </div>

            {/* Widget 6: Calendar & Privacy-Protected Finance */}
            <div className="rounded-3xl bg-[#0F172A] text-white border border-slate-700/80 p-4 space-y-2 shadow-xl">
              <div className="text-xs text-teal-400 font-semibold">HZ · التقويم والملخص المالي</div>
              <div className="text-xs text-slate-300">12:00 · Design Review (Google Calendar)</div>
              <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-400">الرصيد:</span>
                <span className="font-mono-num font-bold text-slate-200">
                  {settings.privacyHidden ? '••••• (محمي بالخصوصية)' : '60,750 ج.م'}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {tab === 'trash' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Trash2 className="size-4 text-slate-400" /> {debtTrash ? (lang === 'en' ? 'Debt Trash' : 'سلة الديون') : (lang === 'en' ? 'Trash & Restore' : 'السلة والاستعادة')}
            </h2>
            {debtTrash && <button type="button" className="rounded-lg bg-subtle px-3 py-2 text-xs"
              onClick={() => navigateToApp('finances', { focusItemId: 'debts' })}>{lang === 'en' ? 'Back to Debts' : 'الرجوع للديون'}</button>}
            {visibleTrash.length > 0 && (
              <button type="button" className="px-3 py-2 rounded-lg border border-rose-600/35 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/10"
                onClick={() => setPurge({ items: visibleTrash, all: true })}>
                {debtTrash ? (lang === 'en' ? 'Empty Debt Trash' : 'إفراغ سلة الديون') : (lang === 'en' ? 'Empty Trash' : 'إفراغ السلة')}
              </button>
            )}
          </div>

          {visibleTrash.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">{lang === 'en' ? 'Trash is empty.' : 'السلة فارغة حاليًا.'}</p>
          ) : (
            <ul className="space-y-2">
              {visibleTrash.map(({ file, title, record }, index) => (
                <li key={file.path + index} className="p-3 rounded-xl bg-subtle flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 flex items-center gap-2"><VaultFileIcon file={file} /><span dir={record ? 'auto' : 'ltr'} className="wrap-anywhere">{title}</span></span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className="px-2 py-1.5 rounded-lg text-sky-700 dark:text-sky-300 hover:bg-sky-500/10 flex items-center gap-1"
                      onClick={() => {
                        const restore = record && restoreRecord[record.kind];
                        if (restore && record) restore(record.id);
                        else void act(() => { if (record) vault.restoreRecord(record.kind, record.id); else vault.restore(file); }, 'تمت الاستعادة');
                      }}>
                      <RotateCcw className="size-3.5" /> استعادة
                    </button>
                    {!record && (
                      <button type="button" className="px-2 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-muted"
                        onClick={() => void act(() => downloadText(file.path.split('/').at(-1)!, file.text, isAttachmentPath(file.path) ? 'image/jpeg' : 'text/markdown'))}>
                        تنزيل
                      </button>
                    )}
                    <button type="button" className="px-2 py-1.5 rounded-lg text-rose-700 dark:text-rose-300 hover:bg-rose-500/10"
                      aria-label={`حذف نهائي: ${title}`} onClick={() => setPurge({ items: [{ file, title }], all: false })}>
                      حذف نهائي
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {purge && (
        <PurgeDialog
          title={purge.all ? 'إفراغ السلة' : 'حذف نهائي'}
          description={purge.all ? `عدد العناصر المحددة للحذف النهائي هو ${purge.items.length}.` : purge.items[0].title}
          onCancel={() => setPurge(undefined)}
          onConfirm={confirmPurge}
        />
      )}
    </div>
  );
}

function PurgeDialog({ title, description, onCancel, onConfirm }: {
  title: string;
  description: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = React.useRef<HTMLDialogElement>(null);
  React.useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal(); }, []);

  return (
    <dialog ref={ref} role="alertdialog" aria-labelledby="purge-title" aria-describedby="purge-description" onClose={onCancel}
      className="m-auto w-[calc(100%_-_2rem)] max-w-md p-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-surface text-slate-900 dark:text-slate-100 shadow-xl backdrop:bg-slate-950/60">
      <h3 id="purge-title" className="text-base font-bold">{title}</h3>
      <div id="purge-description" className="mt-2 space-y-1 text-sm text-slate-600 dark:text-slate-300">
        <p dir="auto" className="wrap-anywhere">{description}</p>
        <p>العناصر المحذوفة نهائيًا لا يمكن استعادتها من سلة التطبيق.</p>
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" className="px-4 py-2 rounded-lg bg-muted text-sm font-semibold" onClick={() => ref.current?.close()}>إلغاء</button>
        <button type="button" className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-sm font-semibold" onClick={() => {
          ref.current?.close();
          onConfirm();
        }}>{title}</button>
      </div>
    </dialog>
  );
}
