import type { AppMeta } from './data/appRegistry';
import type { AppId } from './types/lifeos';

export type AppLanguage = 'ar' | 'en';

export const DEFAULT_DOCK_APPS: AppId[] = ['home', 'tasks', 'calendar', 'habits', 'library'];

export function appDisplayName(app: AppMeta, lang: AppLanguage): string {
  if (lang === 'en') return app.nameEn;
  return app.id === 'home' ? 'اليوم' : app.nameAr;
}

export function appFullTitle(app: AppMeta, lang: AppLanguage): string {
  return lang === 'en' ? app.nameEn : app.nameAr;
}

const DICT = {
  ar: {
    allApps: 'كل التطبيقات',
    allAppsTitle: 'كل تطبيقات HZ Life OS',
    allAppsSubtitle: 'انتقل فورًا لأي تطبيق مع الاحتفاظ بنفس البيانات الحية',
    searchPlaceholder: 'بحث...',
    quickAdd: 'إضافة',
    notifications: 'التنبيهات',
    noPendingNotifications: 'لا توجد تنبيهات معلّقة الآن.',
    settingsTitle: 'المزامنة والإعدادات',
    settingsSubtitle: 'Google Drive للمزامنة · ملفات Markdown · تخصيص التطبيق · نماذج Android Widgets',
    tabSync: 'المزامنة والأجهزة',
    tabVault: 'ملفات Markdown',
    tabCustomize: 'تخصيص التطبيق',
    tabUpdates: 'التحديثات',
    tabWidgets: 'نماذج Android Widgets',
    tabTrash: 'سلة المحذوفات',
    languageTitle: 'لغة التطبيق',
    languageDesc: 'بدّل واجهة التطبيق بين العربية (RTL) والإنجليزية (LTR)',
    dockTitle: 'تخصيص وترتيب الشريط السفلي',
    dockDesc: 'اختر التطبيقات الظاهرة في الشريط السفلي ورتّبها كما تفضل (من 2 إلى 5 تطبيقات)',
    dockReset: 'استعادة الافتراضي',
    accentTitle: 'لون التمييز وأيقونة التطبيق',
    customColorLabel: 'اختر أي درجة لون',
    authorizedDevices: 'الأجهزة المفوّضة لنفس المساحة',
    revokeSession: 'إنهاء الجلسة',
    currentDevice: 'هذا الجهاز',
    refreshDevices: 'تحديث القائمة',
    authorized: 'مفوّض',
    markdownFolderPreview: 'استيراد مجلد Markdown',
  },
  en: {
    allApps: 'All Apps',
    allAppsTitle: 'All HZ Life OS Apps',
    allAppsSubtitle: 'Jump instantly to any module with live synced data',
    searchPlaceholder: 'Search...',
    quickAdd: 'Add',
    notifications: 'Notifications',
    noPendingNotifications: 'No pending notifications right now.',
    settingsTitle: 'Sync & Settings',
    settingsSubtitle: 'Google Drive Sync · Markdown Files · App Customization · Android Widgets',
    tabSync: 'Sync & Devices',
    tabVault: 'Markdown Files',
    tabCustomize: 'App Customization',
    tabUpdates: 'Updates',
    tabWidgets: 'Android Widgets',
    tabTrash: 'Trash',
    languageTitle: 'App Language',
    languageDesc: 'Switch interface between Arabic (RTL) and English (LTR)',
    dockTitle: 'Customize & Reorder Bottom Bar',
    dockDesc: 'Choose which apps appear in the bottom bar and arrange their order (2–5 apps)',
    dockReset: 'Reset Default',
    accentTitle: 'Accent Color & App Icon',
    customColorLabel: 'Pick any shade',
    authorizedDevices: 'Authorized Devices for This Workspace',
    revokeSession: 'Revoke Session',
    currentDevice: 'This Device',
    refreshDevices: 'Refresh',
    authorized: 'Authorized',
    markdownFolderPreview: 'Import Markdown Folder',
  },
} as const;

export type UiKey = keyof typeof DICT.ar;

export function uiText(lang: AppLanguage, key: UiKey): string {
  return DICT[lang][key];
}
