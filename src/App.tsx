import { NativeUpdateControl } from './components/NativeUpdateControl';
import { NotificationGuide } from './components/NotificationGuide';
import { useEffect, useState } from 'react';
import { appsScriptWorkspaceUrl, connectGoogle, googleConfigured, googleWorkspaceScope, readNativeAccount, webAccount, webRpc, type GoogleAccount } from './vault/google';
import { nativeRequest, platform } from './vault/platform';
import { MarkdownVault } from './vault/vault';
import { CalendarApp } from './apps/CalendarApp';
import { FinanceShareViewer } from './apps/FinanceShareViewer';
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
import { WelcomeScreen } from './components/WelcomeScreen';
import './components/welcome.css';
import logo from '../platforms/android/app/src/main/res/drawable/hz_logo.png?inline';
import { ACCENTS, resolveAccent } from './data/accents';
import { DEMO_DATA, LifeOSProvider, useLifeOS } from './store/LifeOSContext';

function AppRouter({ account }: { account?: string }) {
  const { activeApp, settings } = useLifeOS();
  const lang = settings.language === 'en' ? 'en' : 'ar';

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

  return <Shell key={lang}><NativeUpdateControl account={account} />{renderApp()}<NotificationGuide /></Shell>;
}

function SharedWorkspaceLink({ account }: { account: GoogleAccount }) {
  const [authorization, setAuthorization] = useState('');
  const [linked, setLinked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function link(action: 'start' | 'finish', silent = false) {
    if (!silent) {
      setBusy(true);
      setMessage('');
    }
    try {
      if (action === 'start') {
        setAuthorization(await webRpc<string>('shared.start', account.id));
      } else {
        const status = await webRpc<string>('shared.finish', account.id);
        setLinked(status === 'authorized');
        if (status === 'pending' && !silent) setMessage('كمّل موافقة Google في التبويب الآخر، وبعدها اضغط تم التفويض.');
        if (status === 'cancelled') { setAuthorization(''); setMessage('اتلغى التفويض. تقدر تبدأ الربط من جديد.'); }
      }
    } catch (error) {
      if (!silent) setMessage((error as Error).message);
      if (action === 'finish') setAuthorization('');
    } finally {
      if (!silent) setBusy(false);
    }
  }

  useEffect(() => {
    if (!authorization || linked) return;
    const check = () => {
      if (document.visibilityState === 'visible') void link('finish', true);
    };
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    const timer = window.setInterval(check, 3000);
    return () => {
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
      window.clearInterval(timer);
    };
  }, [authorization, linked]);

  return <WelcomeScreen logo={logo} status={message} {...welcomeAppearance()}>
    {linked
      ? <a className="hz-welcome__primary" href={appsScriptWorkspaceUrl('shared')} target="_top">فتح المساحة المشتركة</a>
      : authorization
        ? <>
          <a className="hz-welcome__primary" href={authorization} target="_blank" rel="noreferrer">الموافقة في Google</a>
          <button className="hz-welcome__secondary" disabled={busy} onClick={() => void link('finish')}>تم التفويض</button>
        </>
        : <button className="hz-welcome__primary" disabled={busy} onClick={() => void link('start')}>الدخول بحساب Google</button>}
    {!window.hzGoogle?.legacyRetired && <a className="hz-welcome__secondary" href={appsScriptWorkspaceUrl('legacy')} target="_top">فتح مساحة Apps Script الأصلية</a>}
  </WelcomeScreen>;
}

function welcomeAppearance() {
  const [theme, accent] = localStorage.getItem('hz-welcome-appearance')?.split('.') ?? [];
  return { theme: theme === 'light' || theme === 'dark' ? theme : undefined, accent: accent ? ACCENTS[resolveAccent(accent)].swatch : undefined } as const;
}

export default function App() {
  return /^\/share\/[A-Za-z0-9_-]{43}$/.test(location.pathname) ? <FinanceShareViewer /> : <OwnerApp />;
}

function OwnerApp() {
  const [account, setAccount] = useState<GoogleAccount | undefined>(webAccount);
  const [ready, setReady] = useState(platform === 'Web');
  const [workspace, setWorkspace] = useState<{ scope: string; vault: MarkdownVault }>();
  const [error, setError] = useState('');
  const [useLocal, setUseLocal] = useState(() => localStorage.getItem('hz-continue-locally') === '1');
  const [openingGoogle, setOpeningGoogle] = useState(false);
  const [signInStatus, setSignInStatus] = useState('');
  const scope = googleWorkspaceScope(account);
  const demo = !account && new URLSearchParams(location.search).get('demo') === '1';

  useEffect(() => {
    if (platform === 'Web') return;
    void readNativeAccount().then(value => setAccount(value ?? undefined))
      .catch(error => console.error(error.message)).finally(() => setReady(true));
  }, []);

  useEffect(() => {
    const onRevoked = (event: Event) => {
      const msg = (event as CustomEvent<{ message?: string }>).detail?.message
        || 'تم إنهاء جلسة هذا الجهاز من جهاز آخر. سجّل الدخول مجددًا.';
      localStorage.removeItem('hz-continue-locally');
      setUseLocal(false);
      setAccount(undefined);
      setSignInStatus(msg);
      if (platform === 'Web' && window.hzGoogle?.cloud) {
        window.location.reload();
      }
    };
    window.addEventListener('hz-session-revoked', onRevoked);
    return () => window.removeEventListener('hz-session-revoked', onRevoked);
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
    if (!selected) return false;
    if (platform !== 'Web' && selected.id !== account?.id) {
      await nativeRequest('system.clear');
    }
    setAccount(selected);
    return true;
  };
  const signIn = async () => {
    setOpeningGoogle(true);
    setSignInStatus('كمّل تسجيل الدخول في المتصفح.');
    try {
      if (!(await connectAccount())) {
        setSignInStatus('تفويض Google لم يكتمل. تقدر تحاول تاني.');
      }
    } catch (failure) {
      setSignInStatus((failure as Error).message);
    } finally {
      setOpeningGoogle(false);
    }
  };

  if (account && window.hzGoogle?.linkRequired) return <SharedWorkspaceLink account={account} />;
  if (window.hzGoogle?.legacyClosed) return <WelcomeScreen logo={logo} status="مجلد مساحة Apps Script الأصلية موجود في سلة Google Drive." {...welcomeAppearance()}>
    <a className="hz-welcome__primary" href={appsScriptWorkspaceUrl('shared')} target="_top">فتح المساحة المشتركة</a>
  </WelcomeScreen>;
  if (ready && platform !== 'Web' && googleConfigured() && !account && !demo && !useLocal) {
    return <WelcomeScreen logo={logo} status={signInStatus} {...welcomeAppearance()}>
      <button className="hz-welcome__primary" disabled={openingGoogle} onClick={() => void signIn()}>الدخول بحساب Google</button>
      <button className="hz-welcome__secondary" disabled={openingGoogle} onClick={() => {
        localStorage.setItem('hz-continue-locally', '1');
        setUseLocal(true);
      }}>المتابعة بدون تسجيل دخول</button>
    </WelcomeScreen>;
  }
  if (error) return <p role="alert" className="p-6">تعذر فتح المساحة المحلية. {error}</p>;
  if (!ready || workspace?.scope !== scope) return <p className="p-6">جارٍ فتح المساحة المحلية…</p>;
  return (
    <LifeOSProvider key={scope} account={account} connectAccount={connectAccount} vault={workspace.vault} demo={demo}>
      <AppRouter account={account?.id} />
    </LifeOSProvider>
  );
}
