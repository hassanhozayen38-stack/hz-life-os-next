import type { AppId } from '../types/lifeos';

export interface AppMeta {
  id: AppId;
  nameAr: string;
  nameEn: string;
  shortDesc: string;
  shortDescEn: string;
  iconName: string;
  accent: string;
  dockFavorite?: boolean;
}

export const APP_REGISTRY: AppMeta[] = [
  {
    id: 'home',
    nameAr: 'مساحتي اليوم',
    nameEn: 'Home',
    shortDesc: 'نظرة اليوم والإجراءات السريعة',
    shortDescEn: 'Daily overview & quick actions',
    iconName: 'Home',
    accent: '#0EA5E9',
    dockFavorite: true,
  },
  {
    id: 'tasks',
    nameAr: 'المهام',
    nameEn: 'Tasks',
    shortDesc: 'قائمة، كانبان، وربط PARA',
    shortDescEn: 'List, Kanban & PARA links',
    iconName: 'CheckSquare',
    accent: '#38BDF8',
    dockFavorite: true,
  },
  {
    id: 'calendar',
    nameAr: 'التقويم',
    nameEn: 'Calendar',
    shortDesc: 'شهري، أسبوعي، يومي وGoogle',
    shortDescEn: 'Month, week, day & Google',
    iconName: 'Calendar',
    accent: '#6366F1',
    dockFavorite: true,
  },
  {
    id: 'habits',
    nameAr: 'العادات',
    nameEn: 'Habits',
    shortDesc: 'سلاسل الالتزام والتاريخ',
    shortDescEn: 'Streaks & daily check-ins',
    iconName: 'Flame',
    accent: '#10B981',
    dockFavorite: true,
  },
  {
    id: 'library',
    nameAr: 'مكتبتي',
    nameEn: 'Library',
    shortDesc: 'رف الكتب والقارئ وDrive',
    shortDescEn: 'Bookshelf, PDF reader & Drive',
    iconName: 'BookOpen',
    accent: '#8B5CF6',
    dockFavorite: true,
  },
  {
    id: 'para',
    nameAr: 'PARA',
    nameEn: 'PARA',
    shortDesc: 'Projects / Areas / Resources / Archives',
    shortDescEn: 'Projects / Areas / Resources / Archives',
    iconName: 'FolderKanban',
    accent: '#0284C7',
  },
  {
    id: 'focus',
    nameAr: 'التركيز',
    nameEn: 'Pomodoro',
    shortDesc: 'مؤقت بومودورو والتقارير',
    shortDescEn: 'Pomodoro timer & reports',
    iconName: 'Timer',
    accent: '#F59E0B',
  },
  {
    id: 'knowledge',
    nameAr: 'المعرفة والمراجعة',
    nameEn: 'Knowledge & SRS',
    shortDesc: 'ملاحظات Markdown وبطاقات',
    shortDescEn: 'Markdown notes & flashcards',
    iconName: 'Lightbulb',
    accent: '#A855F7',
  },
  {
    id: 'finances',
    nameAr: 'الماليات',
    nameEn: 'Finances',
    shortDesc: 'المحافظ، الميزانيات والديون',
    shortDescEn: 'Wallets, budgets & debts',
    iconName: 'Wallet',
    accent: '#14B8A6',
  },
  {
    id: 'relationships',
    nameAr: 'العلاقات',
    nameEn: 'Relationships',
    shortDesc: 'الأشخاص والمتابعات والمناسبات',
    shortDescEn: 'People, follow-ups & dates',
    iconName: 'Users',
    accent: '#EC4899',
  },
  {
    id: 'journal',
    nameAr: 'اليوميات',
    nameEn: 'Journal',
    shortDesc: 'تدوين يومي، مزاج وصور',
    shortDescEn: 'Daily entries, mood & photos',
    iconName: 'PenLine',
    accent: '#3B82F6',
  },
  {
    id: 'settings',
    nameAr: 'المزامنة والإعدادات',
    nameEn: 'Sync & Settings',
    shortDesc: 'Google Drive، Markdown والويدجت',
    shortDescEn: 'Google Drive, Markdown & widgets',
    iconName: 'Settings',
    accent: '#64748B',
  },
];

export function getAppMeta(id: AppId): AppMeta {
  return APP_REGISTRY.find((a) => a.id === id) ?? APP_REGISTRY[0];
}
