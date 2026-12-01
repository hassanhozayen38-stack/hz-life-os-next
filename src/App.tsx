import { useEffect, useState } from 'react';
import { appsScriptWorkspaceUrl, connectGoogle, googleWorkspaceScope, readNativeAccount, webAccount, webRpc, type GoogleAccount } from './vault/google';
import { nativeRequest, platform } from './vault/platform';
import { MarkdownVault } from './vault/vault';
import { CalendarApp } from './apps/CalendarApp';
import { FinancesApp } from './apps/FinancesApp';
import { FocusApp } from './apps/FocusApp';
import { HabitsApp } from './apps/HabitsApp';
import { HomeDashboard } from './apps/HomeDashboard';
import { JournalApp } from './apps/JournalApp';
import { KnowledgeApp } from './apps/KnowledgeApp';
import { LibraryApp } from './apps/LibraryApp';
import { ParaApp } from './apps/ParaApp';
import { RelationshipsApp } from './apps/RelationshipsApp';
import { SyncSettingsApp } from './apps/SyncSettingsApp';
import { TasksApp } from './apps/TasksApp';
import { Shell } from './components/Shell';
import { DEMO_DATA, LifeOSProvider, useLifeOS } from './store/LifeOSContext';

function AppRouter() {
  const { activeApp } = useLifeOS();

  const renderApp = () => {
    switch (activeApp) {
      case 'home':
        return <HomeDashboard />;
      case 'tasks':
        return <TasksApp />;
      case 'calendar':
        return <CalendarApp />;
      case 'para':
        return <ParaApp />;
      case 'habits':
        return <HabitsApp />;
      case 'focus':
        return <FocusApp />;
      case 'library':
        return <LibraryApp />;
      case 'knowledge':
        return <KnowledgeApp />;
      case 'finances':
        return <FinancesApp />;
      case 'relationships':
        return <RelationshipsApp />;
      case 'journal':
        return <JournalApp />;
      case 'settings':
        return <SyncSettingsApp />;
      default:
        return <HomeDashboard />;
    }
  };

  return <Shell>{renderApp()}</Shell>;
}

function SharedWorkspaceLink({ account }: { account: GoogleAccount }) {
  const [authorization, setAuthorization] = useState('');
  const [linked, setLinked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function link(action: 'start' | 'finish') {
    setBusy(true);
    setMessage('');
    try {
      if (action === 'start') {
        setAuthorization(await webRpc<string>('shared.start', account.id));
      } else {
        const status = await webRpc<string>('shared.finish', account.id);
        setLinked(status === 'authorized');
        if (status === 'pending') setMessage('كمّل موافقة Google في التبويب الآخر، وبعدها اضغط تم التفويض.');
        if (status === 'cancelled') { setAuthorization(''); setMessage('اتلغى التفويض. تقدر تبدأ الربط من جديد.'); }
      }
    } catch (error) {
      setMessage((error as Error).message);
      if (action === 'finish') setAuthorization('');
    } finally {
      setBusy(false);
    }
  }

  return <main dir="rtl" className="m-auto max-w-lg space-y-4 p-6">
    <h1 className="text-2xl font-bold">ربط مساحة HZ Life OS المشتركة</h1>
    {linked
      ? <a className="block underline" href={appsScriptWorkspaceUrl('shared')} target="_top">فتح المساحة المشتركة</a>
      : <div className="flex flex-wrap gap-4">
        {authorization
          ? <>
            <a className="underline" href={authorization} target="_blank" rel="noreferrer">الموافقة في Google</a>
            <button className="underline" disabled={busy} onClick={() => void link('finish')}>تم التفويض</button>
          </>
          : <button className="underline" disabled={busy} onClick={() => void link('start')}>ابدأ ربط Google</button>}
      </div>}
    {message && <p role="status">{message}</p>}
    <a className="block underline" href={appsScriptWorkspaceUrl('legacy')} target="_top">فتح مساحة Apps Script الأصلية</a>
  </main>;
}

export default function App() {
  const [account, setAccount] = useState<GoogleAccount | undefined>(webAccount);
  const [ready, setReady] = useState(platform === 'Web');
  const [workspace, setWorkspace] = useState<{ scope: string; vault: MarkdownVault }>();
  const [error, setError] = useState('');
  const scope = googleWorkspaceScope(account);
  const demo = !account && new URLSearchParams(location.search).get('demo') === '1';

  useEffect(() => {
    if (platform === 'Web') return;
    void readNativeAccount().then(value => setAccount(value ?? undefined))
      .catch(error => console.error(error.message)).finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const vault = new MarkdownVault(scope, !demo);
    if (demo) vault.seed(DEMO_DATA);
    void vault.initialize().then(() => {
      if (!cancelled) { setWorkspace({ scope, vault }); setError(''); }
    }).catch(error => {
      if (!cancelled) setError(error.message);
    });
    return () => { cancelled = true; };
  }, [scope, demo, ready]);

  const connectAccount = async () => {
    const selected = await connectGoogle();
    if (!selected) return;
    await nativeRequest('system.clear');
    setAccount(selected);
  };

  if (account && window.hzGoogle?.linkRequired) return <SharedWorkspaceLink account={account} />;
  if (error) return <p role="alert" className="p-6">تعذر فتح المساحة المحلية. {error}</p>;
  if (!ready || workspace?.scope !== scope) return <p className="p-6">جارٍ فتح المساحة المحلية…</p>;
  return (
    <LifeOSProvider key={scope} account={account} connectAccount={connectAccount} vault={workspace.vault} demo={demo}>
      <AppRouter />
    </LifeOSProvider>
  );
}
