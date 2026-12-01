import type { CSSProperties, ReactNode } from 'react';

export function WelcomeScreen({ logo, children, status, theme, accent }: {
  logo: string;
  children: ReactNode;
  status?: string;
  theme?: 'dark' | 'light';
  accent?: string;
}) {
  return <main className="hz-welcome" dir="rtl" data-theme={theme} style={accent ? { '--welcome-accent': accent } as CSSProperties : undefined}>
    <section className="hz-welcome__card" aria-labelledby="welcome-title">
      <img src={logo} className="hz-welcome__logo" alt="" width="72" height="72" />
      <h1 id="welcome-title" dir="ltr">HZ Life OS</h1>
      <p className="hz-welcome__description">سجّل الدخول لمزامنة مساحتك الشخصية بين أجهزتك.</p>
      <div className="hz-welcome__actions">{children}</div>
      {status && <p className="hz-welcome__status" role="status">{status}</p>}
    </section>
  </main>;
}
