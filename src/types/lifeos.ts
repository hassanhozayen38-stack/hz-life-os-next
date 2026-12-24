import type { Accent } from '../data/accents';
export type DesignVariant = 'compare' | 'favorites-dock' | 'app-launcher' | 'today-workspace';

export type AppId =
  | 'home'
  | 'tasks'
  | 'calendar'
  | 'para'
  | 'habits'
  | 'focus'
  | 'library'
  | 'knowledge'
  | 'finances'
  | 'relationships'
  | 'journal'
  | 'settings';

export type PriorityLevel = 'urgent' | 'high' | 'medium' | 'low' | 'none';
export type TaskStatus = 'todo' | 'in_progress' | 'done';

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export type TaskReminder =
  | { kind: 'days-before'; days: number; time?: string }
  | { kind: 'minutes-before'; minutes: number };

export interface TaskItem {
  id: string;
  title: string;
  description: string; // Markdown
  status: TaskStatus;
  priority: PriorityLevel;
  durationMinutes?: number; // Estimated length in minutes (used for timeline & gamification weight)
  tags: string[];
  subtasks: Subtask[];
  attachments: string[];
  startDate?: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  dueDate?: string; // YYYY-MM-DD
  endTime?: string; // HH:mm
  recurrence?: 'none' | 'daily' | 'weekly' | 'monthly';
  seriesId?: string;
  reminder?: string;
  reminders?: TaskReminder[];
  projectId?: string;
  areaId?: string;
  estimatedPomodoros?: number;
  completedPomodoros?: number;
  createdAt: string;
  completedAt?: string;
  deletedAt?: string;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  allDay: boolean;
  startTime?: string;
  endTime?: string;
  source: 'event' | 'google_calendar' | 'bill' | 'birthday' | 'followup';
  readOnly?: boolean;
  location?: string;
  calendarName?: string;
  linkedId?: string;
  color: string;
}

export type ParaKind = 'project' | 'area' | 'resource' | 'archive';

export interface ParaMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface ParaItem {
  id: string;
  kind: ParaKind;
  previousKind?: 'project' | 'area' | 'resource';
  title: string;
  subtitle: string;
  coverMode: 'color_icon' | 'image';
  color: string;
  iconName: string;
  coverImage?: string;
  coverAttribution?: string;
  coverAttributionUrl?: string;
  areaId?: string; // for projects
  linkedProjectIds?: string[]; // for resources
  linkedAreaIds?: string[]; // for resources
  status?: 'active' | 'on_hold' | 'completed';
  nextAction?: string;
  dueDate?: string;
  milestones?: ParaMilestone[];
  updatedAt: string;
  deletedAt?: string;
}

export type HabitType = 'binary' | 'quantity' | 'avoid';

export interface HabitItem {
  id: string;
  title: string;
  iconName: string;
  color: string;
  type: HabitType;
  target?: number;
  unit?: string;
  schedule: string; // e.g., "يوميًا" or "5 أيام / أسبوع"
  reminderTime?: string;
  areaId?: string;
  projectId?: string;
  createdAt?: string; // YYYY-MM-DD (used by avoid habits so days before creation are not auto-completed)
  /** Map of YYYY-MM-DD -> boolean (binary), numeric value (quantity), or 'relapsed' | true (avoid) */
  logs: Record<string, number | boolean | 'relapsed'>;
  deletedAt?: string;
}

export interface FocusSessionRecord {
  id: string;
  mode: 'focus' | 'short_break' | 'long_break';
  durationMinutes: number;
  taskId?: string;
  projectId?: string;
  completedAt: string;
  date: string; // YYYY-MM-DD
}

export interface BookHighlight {
  id: string;
  bookId: string;
  page: number;
  chapter: string;
  quote: string;
  note?: string;
  createdAt: string;
  attachment?: string;
  crop?: { x: number; y: number; width: number; height: number };
  convertedToNoteId?: string;
  convertedToCardId?: string;
}

export interface BookItem {
  id: string;
  title: string;
  author: string;
  isbn: string;
  edition: string;
  format: 'PDF' | 'EPUB';
  status: 'reading' | 'want' | 'finished' | 'rereading';
  coverImage?: string;
  coverColor: string;
  totalPages: number;
  currentPage: number;
  furthestPage: number;
  rereadCount: number;
  rating: number;
  personalNotes: string;
  categories: string[]; // supports tree paths like "تطوير الذات / الإنتاجية"
  series?: { name: string; order: number };
  driveStatus: 'cloud_only' | 'downloading' | 'offline_ready' | 'missing_file';
  drivePath: string;
  fileSizeMb: number;
  readingReminder?: string;
  lastReadAt?: string;
  driveFileId?: string;
  driveResourceKey?: string;
  chapters: { title: string; page: number; content: string }[];
  bookmarks: number[];
  highlights: BookHighlight[];
}

export interface InboxCaptureItem {
  id: string;
  text: string;
  createdAt: string;
  source?: string;
}

export interface KnowledgeNote {
  id: string;
  title: string;
  category: string;
  tags: string[];
  content: string; // Markdown with [[WikiLinks]]
  source?: string;
  bookId?: string;
  bookPage?: number;
  projectId?: string;
  areaId?: string;
  attachments: string[];
  pinned: boolean;
  favorite: boolean;
  updatedAt: string;
  revisions: { timestamp: string; summary: string }[];
  deletedAt?: string;
}

export interface FlashcardItem {
  id: string;
  deck: string;
  cardType: 'concept' | 'language' | 'quote';
  front: string;
  back: string;
  pronunciation?: string;
  example?: string;
  sourceTitle?: string;
  sourceBookId?: string;
  attachment?: string;
  sourceBookPage?: number;
  sourceNoteId?: string;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  dueDate: string; // YYYY-MM-DD
  lastReviewedAt?: string;
  reviewHistory?: { date: string; rating: string }[];
}

export type CardNetworkId = 'visa' | 'mastercard' | 'meeza';

export interface WalletItem {
  id: string;
  name: string;
  kind: 'cash' | 'bank' | 'credit' | 'debit' | 'prepaid' | 'mobile' | 'card' | 'savings';
  institutionId?: string;
  cardNetwork?: CardNetworkId;
  cardDesignId?: string;
  cardAccent?: string;
  balance: number;
  currency: string;
  color: string;
  iconName: string;
  includeInTotal: boolean;
  openingBalance?: number;
}

export type TransactionType = 'income' | 'expense' | 'transfer';
export type ExpensePriority = 'essential' | 'normal' | 'leisure';

export interface TransactionItem {
  id: string;
  type: TransactionType;
  amount: number;
  currency: string;
  category: string;
  subCategory?: string;
  walletId: string;
  toWalletId?: string; // for transfers
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  note: string;
  priority?: ExpensePriority;
  recurrence?: 'none' | 'monthly' | 'weekly';
  counterparty?: string;
  receiptName?: string;
  splitNote?: string;
  importKey?: string;
  createdAt?: string;
  deletedAt?: string;
  excludedDates?: string[];
  linkedTransferId?: string;
  deletedWithTransfer?: boolean;
  debtId?: string;
  debtSpread?: boolean;
}

export interface BudgetItem {
  id: string;
  category: string;
  limit: number;
  spent: number;
  color: string;
}

export interface SavingsGoalItem {
  id: string;
  title: string;
  target: number;
  current: number;
  dueDate: string;
  color: string;
}

export interface DebtInstallment {
  dueDate: string;
  amountCents: number;
}

export interface DebtProfile {
  id: string;
  name: string;
  phone?: string;
  personId?: string;
}

export interface DebtItem {
  id: string;
  direction: 'owed_to_me' | 'i_owe';
  person: string;
  title: string;
  totalAmount: number;
  paidAmount: number;
  nextDueDate: string;
  installmentAmount?: number;
  walletId?: string;
  paidCount?: number;
  profileId?: string;
  currency?: string;
  paymentPlan?: DebtInstallment[];
  planPaymentIds?: string[];
  reminderTime?: string;
  deletedAt?: string;
}

export interface PersonContactLog {
  id: string;
  date: string;
  note: string;
  channel: string;
}

export type ContactRelation = 'صديق' | 'قريب' | 'زميل عمل' | 'عميل' | 'عائلة' | 'صديق مقرب' | 'عمل' | 'مرشد';

export interface ContactPhone {
  value: string;
  label?: string;
}

export interface ContactEmail {
  value: string;
  label?: string;
}

export interface PersonItem {
  id: string;
  name: string;
  relation: ContactRelation | 'غير مصنّف';
  relations?: ContactRelation[];
  color: string;
  lastContactDate: string;
  nextFollowUpDate: string;
  followUpDays?: number;
  birthday?: string; // MM-DD
  birthYear?: number;
  birthdayZone?: string;
  birthdayTracked?: boolean;
  phoneOrEmail?: string;
  phone?: string;
  phones?: ContactPhone[];
  email?: string;
  emails?: ContactEmail[];
  photo?: string;
  googleContactResourceName?: string;
  googleContactSyncedAt?: string;
  syncToGoogleContacts?: boolean;
  linkedProjectId?: string;
  linkedTaskId?: string;
  logs: PersonContactLog[];
}

export type JournalPhoto = { label: string } & (
  | { source: 'local' | 'google_photos'; url: string; driveFileId?: never }
  | { source: 'google_photos'; driveFileId: string; url?: never }
);

export interface JournalEntry {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  content: string; // Markdown
  isDraft: boolean;
  mood: 'رائع' | 'هادئ' | 'مركز' | 'مرهق' | 'متوتر';
  energy: number; // 1..5
  gratitude: string[];
  photos: JournalPhoto[];
  reviewType?: 'daily' | 'weekly' | 'monthly' | 'yearly';
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  timeLabel: string;
  sourceApp: AppId;
  sourceId?: string;
  category: 'task' | 'calendar' | 'habit' | 'followup' | 'bill' | 'sync';
  status: 'upcoming' | 'recent' | 'snoozed' | 'done';
  sensitive?: boolean;
}

export interface SyncState {
  connected: boolean;
  email?: string;
  workspaceName: string;
  driveFolder: string;
  lastSyncAt: string;
  pendingCount: number;
  offline: boolean;
  syncing?: boolean;
  synced?: boolean;
  syncError?: string;
  syncErrorAction?: 'reload' | 'relink';
  conflictFile?: {
    path: string;
    localSnippet: string;
    externalSnippet: string;
    externalEditor: string;
  };
  devices: {
    id: string;
    name: string;
    platform: 'Web' | 'Apps Script' | 'Linux' | 'Windows' | 'macOS' | 'Android';
    lastSeen: string;
    authorized: boolean;
    current?: boolean;
  }[];
}

export type RewardActivityKind = 'gaming' | 'movie' | 'series' | 'custom';

export interface TaskGamificationConfig {
  enabled: boolean;
  rewardTitle: string;
  rewardKind: RewardActivityKind;
  maxRewardMinutes: number;
}

export interface AppSettings {
  theme: 'dark' | 'light';
  accent?: Accent;
  customAccentHex?: string;
  language?: 'ar' | 'en';
  dockApps?: AppId[];
  onboardingCompleted?: boolean;
  fontScale: 'small' | 'normal' | 'large';
  soundEnabled: boolean;
  pdfPageSound?: boolean;
  reducedMotion: boolean;
  privacyHidden: boolean;
  androidNotificationsGranted: boolean;
  linuxTrayEnabled: boolean;
  desktopAutostart?: boolean;
  desktopStartHidden?: boolean;
  visibleDashboardCards: string[];
  taskGamification: TaskGamificationConfig;
}

export interface JourneyProgress {
  quickAddTask: boolean;
  switchApps: boolean;
  calendarSchedule: boolean;
  habitPastLog: boolean;
  paraCoverPick: boolean;
  bookQuoteToCard: boolean;
  pomodoroControl: boolean;
  walletTransfer: boolean;
  googleSyncFlow: boolean;
}
