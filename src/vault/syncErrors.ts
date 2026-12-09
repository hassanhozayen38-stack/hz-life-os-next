export type SyncRecoveryAction = 'reload' | 'relink';

export interface SyncErrorContext {
  isAppsScript?: boolean;
  isCloudWeb?: boolean;
  hasSharedLink?: boolean;
}

export interface ClassifiedSyncError {
  message: string;
  action?: SyncRecoveryAction;
}

const APPS_SCRIPT_SESSION_RE = /script ?error|we're sorry|server error|authorization is required|failed to fetch|networkerror|timed out|timeout|انتهت مهلة|انتهت جلسة|unexpected token <|bad gateway|service unavailable|unauthorized|forbidden|\b(?:401|403)\b/i;
const RELINK_RE = /invalid_grant|جدّد ربط حساب google|اربط مساحة cloud run|حساب google تغيّر|تغيّر الحساب النشط|انتهت جلسة تسجيل الدخول/i;
const ARABIC_RE = /[\u0600-\u06FF]/;

export function isAppsScriptTransportError(message: string): boolean {
  const trimmed = message.trim();
  if (!trimmed) return true;
  if (RELINK_RE.test(trimmed)) return false;
  if (APPS_SCRIPT_SESSION_RE.test(trimmed)) return true;
  // Non-Arabic raw platform/browser errors thrown by google.script.run when the iframe session dies.
  return !ARABIC_RE.test(trimmed);
}

export function classifySyncError(error: unknown, context: SyncErrorContext = {}): ClassifiedSyncError {
  const err = error as (Error & { status?: number; appsScriptSessionExpired?: boolean }) | undefined;
  const raw = (typeof error === 'string' ? error : err?.message ?? '').trim();
  const status = err?.status;

  if (RELINK_RE.test(raw)) {
    return {
      message: raw,
      action: context.isCloudWeb ? 'relink' : context.isAppsScript && context.hasSharedLink ? 'relink' : 'relink',
    };
  }

  if (context.isAppsScript && (err?.appsScriptSessionExpired || status === 401 || status === 403 || isAppsScriptTransportError(raw))) {
    return {
      message: 'انتهت جلسة Google Apps Script بعد بقاء التبويب مفتوحًا. اضغط «تحديث الجلسة» لإعادة فتح الصفحة واستئناف المزامنة.',
      action: 'reload',
    };
  }

  if (context.isCloudWeb && status === 401) {
    return {
      message: 'انتهت جلسة تسجيل الدخول على الويب. أعد تسجيل الدخول بحساب Google لاستئناف المزامنة.',
      action: 'relink',
    };
  }

  return {
    message: raw || 'تعذّر إكمال المزامنة. أعد المحاولة بعد لحظات.',
  };
}
