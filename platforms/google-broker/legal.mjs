const escapeHtml = value => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

export function parseAllowedEmails(raw = '') {
  const entries = new Set(
    String(raw)
      .split(',')
      .map(email => email.trim().toLowerCase())
      .filter(Boolean),
  );
  return {
    allowAll: entries.has('*'),
    emails: entries,
    size: entries.size,
  };
}

export function isAllowedGoogleEmail(email, allowlist) {
  if (typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) return false;
  return Boolean(allowlist?.allowAll || allowlist?.emails?.has(normalized));
}

export function isValidGasRedirectUri(value) {
  return typeof value === 'string' && /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,120}\/exec$/.test(value);
}

function legalShell({ title, subtitle, origin, bodyHtml }) {
  const safeOrigin = escapeHtml(origin || '');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} — HZ Life OS</title>
  <style>
    :root { color-scheme: dark light; --bg: #090e1a; --card: #11192c; --ink: #f2f6fc; --muted: #a6b6cf; --border: #26344f; --accent: #38bdf8; }
    @media (prefers-color-scheme: light) {
      :root { --bg: #f4f8fc; --card: #ffffff; --ink: #142038; --muted: #465771; --border: #d7e3f0; --accent: #0284c7; }
    }
    * { box-sizing: border-box; }
    body { margin: 0; font: 16px/1.7 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; background: var(--bg); color: var(--ink); padding: 2rem 1rem 4rem; }
    main { max-width: 820px; margin: 0 auto; background: var(--card); border: 1px solid var(--border); border-radius: 20px; padding: clamp(1.5rem, 4vw, 2.75rem); }
    header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1rem; padding-bottom: 1.25rem; border-bottom: 1px solid var(--border); margin-bottom: 1.75rem; }
    h1 { margin: 0; font-size: clamp(1.5rem, 4vw, 2rem); line-height: 1.25; }
    h2 { margin: 2rem 0 .6rem; font-size: 1.15rem; color: var(--accent); }
    p, li { color: var(--ink); }
    .muted { color: var(--muted); font-size: .95rem; }
    nav { display: flex; flex-wrap: wrap; gap: .75rem; font-size: .92rem; }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .88em; padding: .12rem .35rem; border-radius: 6px; background: color-mix(in srgb, var(--border), transparent 45%); }
    ul { padding-inline-start: 1.35rem; }
    li { margin-bottom: .45rem; }
    .ar { direction: rtl; text-align: right; margin-top: 2.5rem; padding-top: 1.75rem; border-top: 1px solid var(--border); }
    footer { margin-top: 2rem; padding-top: 1.25rem; border-top: 1px solid var(--border); font-size: .9rem; color: var(--muted); display: flex; flex-wrap: wrap; justify-content: space-between; gap: .75rem; }
  </style>
</head>
<body>
  <main>
    <header>
      <div>
        <h1>${escapeHtml(title)}</h1>
        <p class="muted" style="margin:.35rem 0 0">${escapeHtml(subtitle)}</p>
      </div>
      <nav aria-label="Navigation">
        <a href="/">Home / الرئيسية</a>
        <a href="/privacy">Privacy Policy</a>
        <a href="/terms">Terms of Service</a>
      </nav>
    </header>
    ${bodyHtml}
    <footer>
      <span>HZ Life OS · ${safeOrigin}</span>
      <span>Effective Date: December 9, 2026</span>
    </footer>
  </main>
</body>
</html>`;
}

export function privacyPolicyHtml({ origin = '', contactEmail = 'hassanhozayen38@gmail.com' } = {}) {
  const safeEmail = escapeHtml(contactEmail);
  return legalShell({
    title: 'Privacy Policy — HZ Life OS',
    subtitle: 'How HZ Life OS accesses, uses, stores, and protects your Google account data',
    origin,
    bodyHtml: `
      <section>
        <h2>1. Overview</h2>
        <p><strong>HZ Life OS</strong> is a personal productivity and life-management application (tasks, habits, calendar, reading library, personal notes, finances, relationships, and journaling) that syncs each user's private Markdown workspace directly to their own Google Drive across Web, Linux, Windows, and Android.</p>

        <h2>2. Google User Data We Access &amp; Why</h2>
        <p>When you sign in with Google, HZ Life OS requests only the permissions required to deliver user-facing features you choose to use:</p>
        <ul>
          <li><code>openid</code> and <code>email</code>: Identify your account so your workspace, preferences, and local cache remain strictly isolated per Google account.</li>
          <li><code>https://www.googleapis.com/auth/drive.file</code>: Create and synchronize your private <strong>HZ Life OS</strong> folder and Markdown/attachment files created or explicitly opened by you in your own Google Drive. HZ Life OS cannot see unrelated Drive files.</li>
          <li><code>https://www.googleapis.com/auth/calendar.events.readonly</code>: Display your upcoming Google Calendar events inside the HZ Life OS calendar view and reminders.</li>
          <li><code>https://www.googleapis.com/auth/calendar.app.created</code>: Create and maintain a dedicated private birthday calendar owned by you inside your Google Calendar when you save contact birthdays.</li>
          <li><code>https://www.googleapis.com/auth/contacts</code>: Sync contact details (names, phone numbers, email addresses, birthdays) that you choose to link, import, or save between the HZ Life OS Relationships/Debts sections and your own Google Contacts.</li>
          <li><code>https://www.googleapis.com/auth/photospicker.mediaitems.readonly</code>: Import only the single photo you explicitly select in the Google Photos Picker when attaching an image to a journal entry.</li>
        </ul>

        <h2>3. Google API Services User Data Policy (Limited Use)</h2>
        <p><strong>HZ Life OS's use and transfer to any other app of information received from Google APIs will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noreferrer" target="_blank">Google API Services User Data Policy</a>, including the Limited Use requirements.</strong></p>
        <ul>
          <li>We <strong>never</strong> sell, rent, or trade your Google user data.</li>
          <li>We <strong>never</strong> use Google user data for advertising, marketing, or user profiling.</li>
          <li>We <strong>never</strong> use Google Workspace API data to develop, improve, or train generalized AI or machine learning models.</li>
          <li>We <strong>never</strong> share your data with third parties except as strictly required to execute Google API requests on your behalf or comply with applicable law.</li>
        </ul>

        <h2>4. Data Storage, Security &amp; Retention</h2>
        <ul>
          <li><strong>Your Data Lives in Your Own Google Account:</strong> Your Markdown records, attachments, calendar events, and contacts are stored directly in your own Google Drive, Google Calendar, and Google Contacts, plus local device storage for offline access.</li>
          <li><strong>Server-Side Session Data:</strong> Our Cloud Run OAuth broker stores only encrypted session tokens (AES-256-GCM) and a hashed reference to your workspace folder ID so your devices can refresh access tokens and keep one consistent folder. All traffic uses HTTPS/TLS.</li>
          <li><strong>Retention &amp; Deletion:</strong> Web sessions automatically expire after 30 days (or earlier when revoked). You can revoke HZ Life OS access at any time from <a href="https://myaccount.google.com/permissions" rel="noreferrer" target="_blank">Google Account Permissions</a> and delete your <code>HZ Life OS</code> folder directly from Google Drive. To request immediate deletion of any server-side session or workspace mapping record, email <a href="mailto:${safeEmail}">${safeEmail}</a>.</li>
        </ul>

        <h2>5. Contact</h2>
        <p>For privacy questions or data deletion requests, contact the developer at <a href="mailto:${safeEmail}">${safeEmail}</a>.</p>
      </section>

      <section class="ar" lang="ar">
        <h2>ملخص سياسة الخصوصية (بالعربية)</h2>
        <p>تطبيق <strong>HZ Life OS</strong> هو مساحة شخصية لإدارة المهام والعادات والماليات والكتب واليوميات والعلاقات. تُحفظ بياناتك بالكامل داخل <strong>حسابك الشخصي في Google Drive</strong> وتقويمك وجهات اتصالك الخاصة، مع عزل تام بين حساب كل مستخدم وآخر.</p>
        <ul>
          <li>لا نقوم ببيع بياناتك أو مشاركتها أو استخدامها في الإعلانات أو تدريب نماذج الذكاء الاصطناعي مطلقًا.</li>
          <li>صلاحية <code>drive.file</code> تقتصر على مجلد وملفات التطبيق فقط، وصلاحية <code>contacts</code> و<code>calendar</code> و<code>photospicker</code> تُستخدم فقط للميزات التي تفعّلها داخل التطبيق.</li>
          <li>تُخزّن رموز الجلسة مشفّرة (AES-256-GCM) وتُرسل عبر HTTPS فقط، ويمكنك إلغاء صلاحية التطبيق في أي وقت من إعدادات حساب Google أو حذف مجلد <code>HZ Life OS</code> من Google Drive مباشرة، أو مراسلتنا على <a href="mailto:${safeEmail}">${safeEmail}</a>.</li>
        </ul>
      </section>
    `,
  });
}

export function termsOfServiceHtml({ origin = '', contactEmail = 'hassanhozayen38@gmail.com' } = {}) {
  const safeEmail = escapeHtml(contactEmail);
  return legalShell({
    title: 'Terms of Service — HZ Life OS',
    subtitle: 'Terms governing use of the HZ Life OS web, desktop, and mobile applications',
    origin,
    bodyHtml: `
      <section>
        <h2>1. Acceptance of Terms</h2>
        <p>By accessing or using <strong>HZ Life OS</strong> (Web, Android, Linux, or Windows), you agree to these Terms of Service and our <a href="/privacy">Privacy Policy</a>.</p>

        <h2>2. Your Account &amp; Data Ownership</h2>
        <p>You retain 100% ownership of all notes, tasks, financial logs, books, contacts, and files you create or sync through HZ Life OS. Your workspace is stored in your own Google Drive and local device storage; you are responsible for maintaining backups of critical records and securing access to your Google account.</p>

        <h2>3. Acceptable Use</h2>
        <p>You agree to use HZ Life OS only for lawful personal or professional organization and not to attempt to disrupt, reverse-engineer, overload, or bypass authentication or security controls of the synchronization broker.</p>

        <h2>4. Third-Party Services</h2>
        <p>HZ Life OS integrates with Google APIs (Google Drive, Google Calendar, Google Contacts, Google Photos Picker). Your use of those services remains subject to Google's Terms of Service and Privacy Policy.</p>

        <h2>5. Disclaimer &amp; Limitation of Liability</h2>
        <p>HZ Life OS is provided on an "as is" and "as available" basis without warranties of any kind. To the maximum extent permitted by law, the developer is not liable for indirect or consequential damages, data loss, or service interruptions.</p>

        <h2>6. Changes &amp; Contact</h2>
        <p>We may update these terms as the application evolves. Questions can be sent to <a href="mailto:${safeEmail}">${safeEmail}</a>.</p>
      </section>

      <section class="ar" lang="ar">
        <h2>ملخص شروط الاستخدام (بالعربية)</h2>
        <p>باستخدامك لتطبيق <strong>HZ Life OS</strong> فإنك تحتفظ بملكية كاملة لجميع ملفاتك وسجلاتك المخزّنة في حسابك الشخصي على Google Drive وأجهزتك المحلية. يُقدّم التطبيق كما هو لتنظيم حياتك الشخصية، وتخضع خدمات Google المرتبطة به لشروط استخدام Google. لأي استفسار يرجى التواصل عبر <a href="mailto:${safeEmail}">${safeEmail}</a>.</p>
      </section>
    `,
  });
}
