import type {
  ExpensePriority,
  FlashcardItem,
  HabitItem,
  PriorityLevel,
  TaskItem,
  TransactionItem,
  WalletItem,
} from '../types/lifeos';

export function todayIso(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(value => String(value).padStart(2, '0')).join('-');
}

export let TODAY_ISO = typeof location !== 'undefined' && new URLSearchParams(location.search).get('demo') === '1'
  ? '2026-11-28'
  : todayIso();

if (typeof window !== 'undefined' && new URLSearchParams(location.search).get('demo') !== '1') {
  window.setInterval(() => { TODAY_ISO = todayIso(); }, 15_000);
}

/**
 * Formats YYYY-MM-DD offset by deltaDays from a base ISO date string (UTC-safe).
 */
export function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function nextOccurrence(iso: string, recurrence: 'daily' | 'weekly' | 'monthly'): string {
  if (recurrence !== 'monthly') return shiftIsoDate(iso, recurrence === 'daily' ? 1 : 7);
  const [year, month, day] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, last))).toISOString().slice(0, 10);
}

/**
 * Calculates a project's progress (0-100) from non-deleted tasks linked to it.
 */
export function calculateProjectProgress(projectId: string, tasks: TaskItem[]): {
  total: number;
  completed: number;
  percent: number;
} {
  const linked = tasks.filter((t) => !t.deletedAt && t.projectId === projectId);
  if (linked.length === 0) {
    return { total: 0, completed: 0, percent: 0 };
  }
  const completed = linked.filter((t) => t.status === 'done').length;
  return {
    total: linked.length,
    completed,
    percent: Math.round((completed / linked.length) * 100),
  };
}

/**
 * Checks if an avoidance habit has an explicit relapse recorded on dateIso.
 */
export function isHabitRelapsedOnDate(habit: HabitItem, dateIso: string): boolean {
  if (habit.type !== 'avoid') return false;
  const val = habit.logs[dateIso];
  return val === 'relapsed' || val === false;
}

/**
 * Checks if a habit log entry satisfies completion for that day.
 * - Future days (dateIso > todayIso) are never completed.
 * - Avoidance habits ('avoid') auto-complete every day from createdAt through todayIso
 *   unless explicitly marked as 'relapsed' (or false).
 */
export function isHabitCompletedOnDate(
  habit: HabitItem,
  dateIso: string,
  todayIso: string = TODAY_ISO
): boolean {
  if (dateIso > todayIso) return false;
  const val = habit.logs[dateIso];
  if (habit.type === 'avoid') {
    if (val === 'relapsed' || val === false) return false;
    if (val === true) return true;
    if (habit.createdAt && dateIso < habit.createdAt) return false;
    return true;
  }
  if (habit.type === 'binary') {
    return val === true || val === 1;
  }
  const num = typeof val === 'number' ? val : 0;
  const target = habit.target ?? 1;
  return num >= target;
}

/**
 * Calculates current streak ending on todayIso (or yesterday if today isn't logged yet)
 * and 14-day adherence percentage.
 */
export function calculateHabitMetrics(
  habit: HabitItem,
  todayIso: string = TODAY_ISO
): { streak: number; adherence14d: number; completed14d: number } {
  let streak = 0;
  const completedToday = isHabitCompletedOnDate(habit, todayIso);
  let cursorOffset = completedToday ? 0 : -1;

  while (cursorOffset > -365) {
    const dayStr = shiftIsoDate(todayIso, cursorOffset);
    if (isHabitCompletedOnDate(habit, dayStr, todayIso)) {
      streak += 1;
      cursorOffset -= 1;
    } else {
      break;
    }
  }

  let completed14d = 0;
  for (let i = 0; i < 14; i += 1) {
    const d = shiftIsoDate(todayIso, -i);
    if (isHabitCompletedOnDate(habit, d, todayIso)) {
      completed14d += 1;
    }
  }

  return {
    streak,
    completed14d,
    adherence14d: Math.round((completed14d / 14) * 100),
  };
}

export type SrsRating = 'again' | 'hard' | 'good' | 'easy';

/**
 * SM-2 inspired spaced repetition interval & ease update.
 */
export function calculateNextSrsReview(
  card: FlashcardItem,
  rating: SrsRating,
  todayIso: string = TODAY_ISO
): FlashcardItem {
  let ease = card.easeFactor;
  let reps = card.repetitions;
  let interval = card.intervalDays;

  if (rating === 'again') {
    reps = 0;
    interval = 1;
    ease = Math.max(1.3, Number((ease - 0.2).toFixed(2)));
  } else if (rating === 'hard') {
    reps = Math.max(1, reps + 1);
    interval = Math.max(1, Math.round((interval || 1) * 1.2));
    ease = Math.max(1.3, Number((ease - 0.12).toFixed(2)));
  } else if (rating === 'good') {
    reps += 1;
    if (reps === 1) interval = 1;
    else if (reps === 2) interval = 4;
    else interval = Math.max(2, Math.round(interval * ease));
  } else {
    // easy
    reps += 1;
    if (reps === 1) interval = 4;
    else interval = Math.max(5, Math.round(interval * ease * 1.3));
    ease = Number((ease + 0.15).toFixed(2));
  }

  return {
    ...card,
    easeFactor: ease,
    repetitions: reps,
    intervalDays: interval,
    dueDate: shiftIsoDate(todayIso, interval),
    lastReviewedAt: todayIso,
  };
}

/**
 * Computes financial summary strictly separating wallet-to-wallet transfers
 * so income and expense totals remain accurate.
 */
export function computeFinanceSummary(
  wallets: WalletItem[],
  transactions: TransactionItem[]
): {
  totalBalance: number;
  totalIncome: number;
  totalExpense: number;
  totalTransfers: number;
  netCashflow: number;
} {
  const totalBalance = wallets
    .filter((w) => w.includeInTotal)
    .reduce((sum, w) => sum + w.balance, 0);

  let totalIncome = 0;
  let totalExpense = 0;
  let totalTransfers = 0;

  for (const tx of transactions) {
    if (tx.type === 'income') totalIncome += tx.amount;
    else if (tx.type === 'expense') totalExpense += tx.amount;
    else if (tx.type === 'transfer') totalTransfers += tx.amount;
  }

  return {
    totalBalance,
    totalIncome,
    totalExpense,
    totalTransfers,
    netCashflow: totalIncome - totalExpense,
  };
}

/**
 * Pure wallet balance updater for income, expense, and wallet transfers.
 */
export function applyWalletTransaction(
  wallets: WalletItem[],
  tx: Pick<TransactionItem, 'type' | 'amount' | 'walletId' | 'toWalletId'>
): WalletItem[] {
  return wallets.map((w) => {
    if (tx.type === 'income' && w.id === tx.walletId) {
      return { ...w, balance: w.balance + tx.amount };
    }
    if (tx.type === 'expense' && w.id === tx.walletId) {
      return { ...w, balance: w.balance - tx.amount };
    }
    if (tx.type === 'transfer') {
      if (w.id === tx.walletId) {
        return { ...w, balance: w.balance - tx.amount };
      }
      if (w.id === tx.toWalletId) {
        return { ...w, balance: w.balance + tx.amount };
      }
    }
    return w;
  });
}

/**
 * Validates quick task title input.
 */
export function validateTaskTitle(title: string): string | null {
  const trimmed = title.trim();
  if (!trimmed) return 'اكتب عنوان المهمة أولًا.';
  if (trimmed.length < 2) return 'عنوان المهمة قصير جدًا.';
  return null;
}

export function parseTransactionAmount(input: string): number {
  const normalized = input.trim()
    .replace(/[٠-٩۰-۹]/gu, digit => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) % 10))
    .replace(/[٫,]/gu, '.');
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/u.test(normalized)) return NaN;
  const amount = Number(normalized);
  return Number.isSafeInteger(Math.round(amount * 100)) ? amount : NaN;
}

/**
 * Validates financial transaction input before applying.
 */
export function validateTransactionInput(input: {
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  walletId: string;
  toWalletId?: string;
}): string | null {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return 'أدخل مبلغًا أكبر من صفر بمنزلتين عشريتين على الأكثر.';
  }
  if (!input.walletId) {
    return 'اختر المحفظة الأساسية.';
  }
  if (input.type === 'transfer') {
    if (!input.toWalletId) return 'اختر المحفظة المحوّل إليها.';
    if (input.walletId === input.toWalletId) {
      return 'لا يمكن التحويل إلى نفس المحفظة.';
    }
  }
  return null;
}

/**
 * Formats currency or hides it when privacy mask is enabled.
 */
export function formatCurrency(
  amount: number,
  privacyHidden: boolean,
  currency = 'ج.م'
): string {
  if (privacyHidden) return '•••••';
  const minimumFractionDigits = currency === 'ج.م' && !Number.isInteger(amount) ? 2 : 0;
  return `${amount.toLocaleString('en-US', { minimumFractionDigits })} ${currency}`;
}

/**
 * Converts HH:mm to minutes from midnight for timeline/day-view positioning.
 */
export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Converts minutes from midnight back to HH:mm clamped within 06:00 - 23:45.
 */
export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(360, Math.min(23 * 60 + 45, Math.round(totalMinutes / 15) * 15));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Snaps raw minutes to a fixed step (default 15 minutes — :00, :15, :30, :45)
 * within [minMinutes, maxMinutes].
 */
export function snapMinutesToInterval(
  rawMinutes: number,
  stepMinutes = 15,
  minMinutes = 8 * 60,
  maxMinutes = 23 * 60
): number {
  const snapped = Math.round(rawMinutes / stepMinutes) * stepMinutes;
  return Math.max(minMinutes, Math.min(maxMinutes, snapped));
}

/**
 * Computes a quarter-hour snapped selection range when dragging on the day timeline.
 */
export function computeDraggedRange(
  anchorMinutes: number,
  currentMinutes: number,
  stepMinutes = 15,
  minMinutes = 8 * 60,
  maxMinutes = 23 * 60
): { startMinutes: number; endMinutes: number; startTime: string; endTime: string; durationMinutes: number } {
  const a = snapMinutesToInterval(anchorMinutes, stepMinutes, minMinutes, maxMinutes - stepMinutes);
  const b = snapMinutesToInterval(currentMinutes, stepMinutes, minMinutes, maxMinutes);
  const startMinutes = Math.min(a, b);
  const endMinutes = Math.min(maxMinutes, Math.max(startMinutes + stepMinutes, Math.max(a, b) + (a === b ? stepMinutes : 0)));
  return {
    startMinutes,
    endMinutes,
    startTime: minutesToTime(startMinutes),
    endTime: minutesToTime(endMinutes),
    durationMinutes: endMinutes - startMinutes,
  };
}

/**
 * Computes moved task start/end times preserving duration with 15-minute precision.
 */
export function computeMovedTaskTimes(
  origStartMinutes: number,
  origEndMinutes: number,
  deltaMinutes: number,
  stepMinutes = 15,
  minMinutes = 8 * 60,
  maxMinutes = 23 * 60
): { startTime: string; endTime: string } {
  const duration = Math.max(stepMinutes, origEndMinutes - origStartMinutes);
  const snappedDelta = Math.round(deltaMinutes / stepMinutes) * stepMinutes;
  const maxStart = Math.max(minMinutes, maxMinutes - duration);
  const nextStart = Math.max(minMinutes, Math.min(maxStart, origStartMinutes + snappedDelta));
  return {
    startTime: minutesToTime(nextStart),
    endTime: minutesToTime(nextStart + duration),
  };
}

/**
 * Computes resized task endTime with 15-minute precision (minimum 15 minutes).
 */
export function computeResizedTaskEnd(
  origStartMinutes: number,
  origEndMinutes: number,
  deltaMinutes: number,
  stepMinutes = 15,
  maxMinutes = 23 * 60
): string {
  const snappedDelta = Math.round(deltaMinutes / stepMinutes) * stepMinutes;
  const nextEnd = Math.max(origStartMinutes + stepMinutes, Math.min(maxMinutes, origEndMinutes + snappedDelta));
  return minutesToTime(nextEnd);
}

/**
 * Default importance-based priority mapping for all Masarif expense & debt categories
 * (parent categories and subcategories).
 * Key format: "ParentName" or "ParentName/SubName".
 */
export const DEFAULT_CATEGORY_PRIORITIES: Record<string, ExpensePriority> = {
  // === أساسي (Essential / Needs) ===
  'الغذاء': 'essential',
  'المواصلات': 'essential',
  'المواصلات/البنزين': 'essential',
  'المواصلات/الصيانة': 'essential',
  'المواصلات/الجراج': 'normal',
  'المواصلات/الأجرة': 'essential',
  'فواتير': 'essential',
  'فواتير/الكهرباء': 'essential',
  'فواتير/الغاز': 'essential',
  'فواتير/الإنترنت': 'essential',
  'فواتير/الإتصالات': 'essential',
  'فواتير/الإيجار': 'essential',
  'فواتير/المياه': 'essential',
  'فواتير/التلفاز': 'leisure',
  'الأسرة': 'essential',
  'الأسرة/الأطفال': 'essential',
  'الأسرة/الصيانة المنزلية': 'essential',
  'الأسرة/الخدمات': 'normal',
  'الأسرة/الحيوانات الأليفة': 'normal',
  'التعليم': 'essential',
  'التعليم/كتب دراسية': 'essential',
  'التعليم/الدورات التدريبية': 'normal',
  'إستثمار': 'essential',
  'الصحة و اللياقة البدنيه': 'essential',
  'الصحة و اللياقة البدنيه/الأطباء': 'essential',
  'الصحة و اللياقة البدنيه/الأدوية': 'essential',
  'الصحة و اللياقة البدنيه/العناية الشخصية': 'normal',
  'الصحة و اللياقة البدنيه/الانشطة الرياضية': 'normal',
  'التأمينات': 'essential',
  'التبرعات و الهدايا/الزكاة': 'essential',
  'دفع ديون و أقساط': 'essential',

  // === عادي (Normal / Regular) ===
  'تحويل رصيد': 'essential',
  'رسوم تحويل': 'essential',
  'رسوم سحب': 'essential',
  'سحب رصيد': 'normal',
  'السحب النقدي': 'normal',
  'الرسوم و الإشتراكات': 'normal',
  'التبرعات و الهدايا': 'normal',
  'التبرعات و الهدايا/الصدقة': 'normal',
  'التسوق': 'normal',
  'التسوق/ملابس': 'normal',
  'التسوق/الكترونيات': 'normal',
  'التسوق/أحذية': 'normal',
  'أخرى': 'normal',

  // === ترفيهي (Leisure / Entertainment) ===
  'الغذاء/المقاهي': 'leisure',
  'الغذاء/المطاعم': 'leisure',
  'الترفيه': 'leisure',
  'الترفيه/العاب': 'leisure',
  'الترفيه/أفلام و صوتيات': 'leisure',
  'التبرعات و الهدايا/الهدايا': 'leisure',
  'التسوق/اكسسوارات': 'leisure',
  'السفر': 'leisure',
};

export function getCategoryPriorityKey(category: string, subCategory?: string): string {
  return subCategory ? `${category}/${subCategory}` : category;
}

/**
 * Resolves the default expense priority (أساسي / عادي / ترفيهي) for a category or subcategory.
 * Precedence: user override (sub -> parent) -> built-in default (sub -> parent) -> 'normal'.
 */
export function getDefaultExpensePriority(
  category: string,
  subCategory?: string,
  overrides?: Record<string, ExpensePriority>
): ExpensePriority {
  const subKey = subCategory ? getCategoryPriorityKey(category, subCategory) : null;
  if (subKey && overrides?.[subKey]) return overrides[subKey];
  if (subKey && DEFAULT_CATEGORY_PRIORITIES[subKey]) return DEFAULT_CATEGORY_PRIORITIES[subKey];
  if (overrides?.[category]) return overrides[category];
  if (DEFAULT_CATEGORY_PRIORITIES[category]) return DEFAULT_CATEGORY_PRIORITIES[category];
  return 'normal';
}

export interface ExpensePriorityCategorySlice {
  category: string;
  subCategory?: string;
  amount: number;
  count: number;
  percentageOfTier: number;
}

export interface ExpensePriorityTierSummary {
  priority: ExpensePriority;
  total: number;
  percentage: number;
  count: number;
  topCategories: ExpensePriorityCategorySlice[];
}

export interface ExpensePriorityReport {
  totalExpense: number;
  totalCount: number;
  tiers: ExpensePriorityTierSummary[];
  insight: string;
}

/**
 * Aggregates all expense transactions into a 3-tier priority report (أساسي / عادي / ترفيهي),
 * falling back to each category's importance default if a transaction has no explicit priority.
 */
export function computeExpensePriorityReport(
  transactions: TransactionItem[],
  overrides?: Record<string, ExpensePriority>
): ExpensePriorityReport {
  const expenses = transactions.filter((tx) => tx.type === 'expense');
  const totalExpense = expenses.reduce((sum, tx) => sum + tx.amount, 0);

  const buckets: Record<
    ExpensePriority,
    { total: number; count: number; cats: Map<string, { category: string; subCategory?: string; amount: number; count: number }> }
  > = {
    essential: { total: 0, count: 0, cats: new Map() },
    normal: { total: 0, count: 0, cats: new Map() },
    leisure: { total: 0, count: 0, cats: new Map() },
  };

  for (const tx of expenses) {
    const tier: ExpensePriority =
      tx.priority ?? getDefaultExpensePriority(tx.category, tx.subCategory, overrides);
    const bucket = buckets[tier];
    bucket.total += tx.amount;
    bucket.count += 1;
    const key = getCategoryPriorityKey(tx.category, tx.subCategory);
    const prev = bucket.cats.get(key) ?? {
      category: tx.category,
      subCategory: tx.subCategory,
      amount: 0,
      count: 0,
    };
    prev.amount += tx.amount;
    prev.count += 1;
    bucket.cats.set(key, prev);
  }

  const order: ExpensePriority[] = ['essential', 'normal', 'leisure'];
  const tiers: ExpensePriorityTierSummary[] = order.map((priority) => {
    const b = buckets[priority];
    const percentage = totalExpense > 0 ? Math.round((b.total / totalExpense) * 100) : 0;
    const topCategories = Array.from(b.cats.values())
      .sort((a, z) => z.amount - a.amount)
      .map((item) => ({
        ...item,
        percentageOfTier: b.total > 0 ? Math.round((item.amount / b.total) * 100) : 0,
      }));
    return {
      priority,
      total: b.total,
      percentage,
      count: b.count,
      topCategories,
    };
  });

  const essentialPct = tiers[0].percentage;
  const leisurePct = tiers[2].percentage;

  let insight = 'ابدأ بتسجيل مصاريفك ليظهر تحليل التوازن بين الأساسي والعادي والترفيهي.';
  if (totalExpense > 0) {
    if (leisurePct > 30) {
      insight = `نسبة المصاريف الترفيهية (${leisurePct}%) أعلى من الحد الموصى به (30%) — مراجعة المقاهي والمطاعم والترفيه ستوفر لك هامش ادخار أعلى.`;
    } else if (essentialPct >= 45 && leisurePct <= 25) {
      insight = `توزيع مصاريفك متوازن وصحي: الأساسيات (${essentialPct}%) مضبوطة والترفيه (${leisurePct}%) ضمن النطاق الآمن.`;
    } else if (essentialPct > 75) {
      insight = `الالتزامات الأساسية تمثل (${essentialPct}%) من إنفاقك — راجع الفواتير الثابتة أو خطط لرفع الدخل لتوسيع هامش المرونة.`;
    } else {
      insight = `الإنفاق العادي واليومي يشكل نسبة ملحوظة — يمكنك تحويل جزء منه للادخار أو الاستثمار إذا لزم الأمر.`;
    }
  }

  return {
    totalExpense,
    totalCount: expenses.length,
    tiers,
    insight,
  };
}

/**
 * Importance flag weight multipliers for daily task gamification.
 * Combined with task duration (durationMinutes * flagWeight) to determine
 * how much entertainment reward time each task unlocks.
 */
export const TASK_FLAG_WEIGHTS: Record<PriorityLevel, number> = {
  urgent: 2.0,
  high: 1.5,
  medium: 1.0,
  low: 0.6,
  none: 0.5,
};

/**
 * Resolves a task's effective duration in minutes:
 * explicit durationMinutes -> (endTime - startTime) -> estimatedPomodoros * 30 -> default 60m.
 */
export function getTaskDurationMinutes(task: Pick<TaskItem, 'durationMinutes' | 'startTime' | 'endTime' | 'estimatedPomodoros'>): number {
  if (typeof task.durationMinutes === 'number' && Number.isFinite(task.durationMinutes) && task.durationMinutes > 0) {
    return Math.round(task.durationMinutes);
  }
  if (task.startTime && task.endTime) {
    const diff = timeToMinutes(task.endTime) - timeToMinutes(task.startTime);
    if (diff > 0) return diff;
  }
  if (typeof task.estimatedPomodoros === 'number' && task.estimatedPomodoros > 0) {
    return task.estimatedPomodoros * 30;
  }
  return 60;
}

/**
 * Formats minutes into natural, readable Arabic duration text (e.g., "ساعتان", "ساعة و30 دقيقة", "45 دقيقة").
 */
export function formatArabicDuration(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  if (mins === 0) return '0 دقيقة';
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;

  if (hours === 0) return `${rem} دقيقة`;

  const hourLabel =
    hours === 1 ? 'ساعة' : hours === 2 ? 'ساعتان' : hours <= 10 ? `${hours} ساعات` : `${hours} ساعة`;

  if (rem === 0) return hourLabel;
  if (rem === 30) return `${hourLabel} ونصف`;
  if (rem === 15) return `${hourLabel} وربع`;
  return `${hourLabel} و${rem} دقيقة`;
}

export interface TaskGamificationBreakdown {
  taskId: string;
  durationMinutes: number;
  flagWeight: number;
  score: number;
  rewardMinutesWorth: number;
  completed: boolean;
}

export interface DailyGamificationResult {
  totalTasks: number;
  completedTasks: number;
  totalScore: number;
  completedScore: number;
  weightedPercent: number;
  maxRewardMinutes: number;
  earnedMinutes: number;
  remainingMinutes: number;
  breakdownByTaskId: Record<string, TaskGamificationBreakdown>;
}

/**
 * Calculates earned daily entertainment reward minutes based on BOTH:
 * 1) Task duration (longer tasks carry more weight)
 * 2) Task importance flag (urgent 2.0x, high 1.5x, medium 1.0x, low 0.6x, none 0.5x)
 */
export function calculateDailyGamificationReward(
  tasks: TaskItem[],
  maxRewardMinutes: number,
  dateIso: string = TODAY_ISO
): DailyGamificationResult {
  const safeMax = Math.max(0, Math.round(maxRewardMinutes));
  const dailyTasks = tasks.filter((t) => !t.deletedAt && t.dueDate === dateIso);

  let totalScore = 0;
  let completedScore = 0;
  let completedTasks = 0;

  const rawEntries = dailyTasks.map((t) => {
    const durationMinutes = getTaskDurationMinutes(t);
    const flagWeight = TASK_FLAG_WEIGHTS[t.priority] ?? 1.0;
    const score = durationMinutes * flagWeight;
    const completed = t.status === 'done';
    totalScore += score;
    if (completed) {
      completedScore += score;
      completedTasks += 1;
    }
    return { taskId: t.id, durationMinutes, flagWeight, score, completed };
  });

  const ratio = totalScore > 0 ? completedScore / totalScore : 0;
  const weightedPercent = Math.round(ratio * 100);
  const earnedMinutes = totalScore > 0 ? Math.round(ratio * safeMax) : 0;
  const remainingMinutes = Math.max(0, safeMax - earnedMinutes);

  const breakdownByTaskId: Record<string, TaskGamificationBreakdown> = {};
  for (const entry of rawEntries) {
    breakdownByTaskId[entry.taskId] = {
      ...entry,
      rewardMinutesWorth: totalScore > 0 ? Math.round((entry.score / totalScore) * safeMax) : 0,
    };
  }

  return {
    totalTasks: dailyTasks.length,
    completedTasks,
    totalScore,
    completedScore,
    weightedPercent,
    maxRewardMinutes: safeMax,
    earnedMinutes,
    remainingMinutes,
    breakdownByTaskId,
  };
}
