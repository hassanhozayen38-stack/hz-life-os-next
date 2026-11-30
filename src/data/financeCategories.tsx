import React from 'react';
import { DynamicIcon } from '../components/BrandMark';

export type FinanceCategoryGroup = 'expense' | 'income' | 'debt';

export interface FinanceSubCategory {
  id: string;
  name: string;
  iconName: string;
  bgFrom: string;
  bgTo: string;
  iconColor?: string;
}

export interface FinanceCategoryNode {
  id: string;
  name: string;
  group: FinanceCategoryGroup;
  subtitle?: string;
  iconName: string;
  bgFrom: string;
  bgTo: string;
  iconColor?: string;
  children?: FinanceSubCategory[];
}

/**
 * Complete hierarchical Masarif-style category tree (Expense / Income / Debts)
 * with colorful circular badge visuals. Users may pick a parent category alone
 * OR any of its indented subcategories.
 */
export const FINANCE_CATEGORIES: FinanceCategoryNode[] = [
  // ===================== المصروف (EXPENSE) =====================
  {
    id: 'exp-transfer',
    name: 'تحويل رصيد',
    group: 'expense',
    iconName: 'ArrowLeftRight',
    bgFrom: '#0F766E',
    bgTo: '#22C55E',
  },
  {
    id: 'exp-withdraw-bal',
    name: 'سحب رصيد',
    group: 'expense',
    iconName: 'BanknoteArrowDown',
    bgFrom: '#0EA5E9',
    bgTo: '#14B8A6',
  },
  {
    id: 'exp-food',
    name: 'الغذاء',
    group: 'expense',
    iconName: 'Utensils',
    bgFrom: '#EA580C',
    bgTo: '#F59E0B',
    children: [
      { id: 'exp-food-cafes', name: 'المقاهي', iconName: 'Coffee', bgFrom: '#F59E0B', bgTo: '#FCD34D', iconColor: '#78350F' },
      { id: 'exp-food-restaurants', name: 'المطاعم', iconName: 'Utensils', bgFrom: '#0EA5E9', bgTo: '#38BDF8' },
    ],
  },
  {
    id: 'exp-transport',
    name: 'المواصلات',
    group: 'expense',
    iconName: 'Car',
    bgFrom: '#DC2626',
    bgTo: '#F97316',
    children: [
      { id: 'exp-tr-fuel', name: 'البنزين', iconName: 'Fuel', bgFrom: '#EAB308', bgTo: '#FDE047', iconColor: '#422006' },
      { id: 'exp-tr-maint', name: 'الصيانة', iconName: 'Wrench', bgFrom: '#16A34A', bgTo: '#4ADE80' },
      { id: 'exp-tr-garage', name: 'الجراج', iconName: 'CircleParking', bgFrom: '#0284C7', bgTo: '#38BDF8' },
      { id: 'exp-tr-fare', name: 'الأجرة', iconName: 'Bus', bgFrom: '#CA8A04', bgTo: '#FACC15', iconColor: '#422006' },
    ],
  },
  {
    id: 'exp-bills',
    name: 'فواتير',
    group: 'expense',
    iconName: 'ReceiptText',
    bgFrom: '#6366F1',
    bgTo: '#EC4899',
    children: [
      { id: 'exp-bill-elec', name: 'الكهرباء', iconName: 'Zap', bgFrom: '#10B981', bgTo: '#34D399' },
      { id: 'exp-bill-gas', name: 'الغاز', iconName: 'Flame', bgFrom: '#EC4899', bgTo: '#F43F5E' },
      { id: 'exp-bill-net', name: 'الإنترنت', iconName: 'Wifi', bgFrom: '#16A34A', bgTo: '#22C55E' },
      { id: 'exp-bill-tel', name: 'الإتصالات', iconName: 'Phone', bgFrom: '#F59E0B', bgTo: '#FBBF24', iconColor: '#451A03' },
      { id: 'exp-bill-rent', name: 'الإيجار', iconName: 'KeyRound', bgFrom: '#475569', bgTo: '#94A3B8' },
      { id: 'exp-bill-tv', name: 'التلفاز', iconName: 'Tv', bgFrom: '#1E3A8A', bgTo: '#3B82F6' },
      { id: 'exp-bill-water', name: 'المياه', iconName: 'Droplets', bgFrom: '#10B981', bgTo: '#06B6D4' },
    ],
  },
  {
    id: 'exp-family',
    name: 'الأسرة',
    group: 'expense',
    iconName: 'Home',
    bgFrom: '#F97316',
    bgTo: '#FB923C',
    children: [
      { id: 'exp-fam-kids', name: 'الأطفال', iconName: 'Baby', bgFrom: '#06B6D4', bgTo: '#67E8F9', iconColor: '#083344' },
      { id: 'exp-fam-home', name: 'الصيانة المنزلية', iconName: 'Hammer', bgFrom: '#DB2777', bgTo: '#F472B6' },
      { id: 'exp-fam-services', name: 'الخدمات', iconName: 'HandHelping', bgFrom: '#0284C7', bgTo: '#38BDF8' },
      { id: 'exp-fam-pets', name: 'الحيوانات الأليفة', iconName: 'PawPrint', bgFrom: '#EA580C', bgTo: '#FDBA74' },
    ],
  },
  {
    id: 'exp-education',
    name: 'التعليم',
    group: 'expense',
    iconName: 'GraduationCap',
    bgFrom: '#CA8A04',
    bgTo: '#FACC15',
    iconColor: '#1E293B',
    children: [
      { id: 'exp-edu-books', name: 'كتب دراسية', iconName: 'BookOpen', bgFrom: '#1D4ED8', bgTo: '#38BDF8' },
      { id: 'exp-edu-courses', name: 'الدورات التدريبية', iconName: 'NotebookPen', bgFrom: '#EAB308', bgTo: '#FDE047', iconColor: '#1E293B' },
    ],
  },
  {
    id: 'exp-invest',
    name: 'إستثمار',
    group: 'expense',
    iconName: 'TrendingUp',
    bgFrom: '#0EA5E9',
    bgTo: '#38BDF8',
  },
  {
    id: 'exp-entertainment',
    name: 'الترفيه',
    group: 'expense',
    iconName: 'Tv',
    bgFrom: '#10B981',
    bgTo: '#8B5CF6',
    children: [
      { id: 'exp-ent-games', name: 'العاب', iconName: 'Gamepad2', bgFrom: '#0EA5E9', bgTo: '#38BDF8' },
      { id: 'exp-ent-media', name: 'أفلام و صوتيات', iconName: 'Film', bgFrom: '#7C3AED', bgTo: '#EC4899' },
    ],
  },
  {
    id: 'exp-fees',
    name: 'الرسوم و الإشتراكات',
    group: 'expense',
    iconName: 'Receipt',
    bgFrom: '#0284C7',
    bgTo: '#6366F1',
  },
  {
    id: 'exp-charity',
    name: 'التبرعات و الهدايا',
    group: 'expense',
    iconName: 'HandHeart',
    bgFrom: '#1D4ED8',
    bgTo: '#F43F5E',
    children: [
      { id: 'exp-char-sadaqa', name: 'الصدقة', iconName: 'HandHeart', bgFrom: '#6366F1', bgTo: '#FBBF24' },
      { id: 'exp-char-zakat', name: 'الزكاة', iconName: 'HeartHandshake', bgFrom: '#16A34A', bgTo: '#4ADE80' },
      { id: 'exp-char-gifts', name: 'الهدايا', iconName: 'Gift', bgFrom: '#15803D', bgTo: '#F97316' },
    ],
  },
  {
    id: 'exp-health',
    name: 'الصحة و اللياقة البدنيه',
    group: 'expense',
    iconName: 'HeartPulse',
    bgFrom: '#0EA5E9',
    bgTo: '#EF4444',
    children: [
      { id: 'exp-hlth-doc', name: 'الأطباء', iconName: 'Stethoscope', bgFrom: '#0284C7', bgTo: '#7DD3FC' },
      { id: 'exp-hlth-med', name: 'الأدوية', iconName: 'Pill', bgFrom: '#E11D48', bgTo: '#FB7185' },
      { id: 'exp-hlth-care', name: 'العناية الشخصية', iconName: 'Scissors', bgFrom: '#7C3AED', bgTo: '#C4B5FD' },
      { id: 'exp-hlth-sport', name: 'الانشطة الرياضية', iconName: 'Dumbbell', bgFrom: '#84CC16', bgTo: '#22C55E' },
    ],
  },
  {
    id: 'exp-insurance',
    name: 'التأمينات',
    group: 'expense',
    iconName: 'ShieldCheck',
    bgFrom: '#10B981',
    bgTo: '#FACC15',
    iconColor: '#064E3B',
  },
  {
    id: 'exp-shopping',
    name: 'التسوق',
    group: 'expense',
    iconName: 'ShoppingBag',
    bgFrom: '#EC4899',
    bgTo: '#F59E0B',
    children: [
      { id: 'exp-shop-acc', name: 'اكسسوارات', iconName: 'Watch', bgFrom: '#0F766E', bgTo: '#14B8A6' },
      { id: 'exp-shop-clothes', name: 'ملابس', iconName: 'Shirt', bgFrom: '#DC2626', bgTo: '#F87171' },
      { id: 'exp-shop-elec', name: 'الكترونيات', iconName: 'Smartphone', bgFrom: '#2563EB', bgTo: '#60A5FA' },
      { id: 'exp-shop-shoes', name: 'أحذية', iconName: 'Footprints', bgFrom: '#D97706', bgTo: '#FBBF24' },
    ],
  },
  {
    id: 'exp-travel',
    name: 'السفر',
    group: 'expense',
    iconName: 'Plane',
    bgFrom: '#4F46E5',
    bgTo: '#F59E0B',
  },
  {
    id: 'exp-cash-withdraw',
    name: 'السحب النقدي',
    group: 'expense',
    iconName: 'Banknote',
    bgFrom: '#0EA5E9',
    bgTo: '#22C55E',
  },
  {
    id: 'exp-other',
    name: 'أخرى',
    group: 'expense',
    iconName: 'Package',
    bgFrom: '#F97316',
    bgTo: '#EF4444',
  },

  // ===================== الدخل (INCOME) =====================
  {
    id: 'inc-salary',
    name: 'الراتب',
    group: 'income',
    iconName: 'Banknote',
    bgFrom: '#EAB308',
    bgTo: '#22C55E',
    iconColor: '#052E16',
  },
  {
    id: 'inc-bonus',
    name: 'المكافآت',
    group: 'income',
    iconName: 'Trophy',
    bgFrom: '#1E3A8A',
    bgTo: '#F59E0B',
  },
  {
    id: 'inc-gifts',
    name: 'الهدايا',
    group: 'income',
    iconName: 'Gift',
    bgFrom: '#16A34A',
    bgTo: '#4ADE80',
  },
  {
    id: 'inc-sales',
    name: 'المبيعات',
    group: 'income',
    iconName: 'Tag',
    bgFrom: '#EC4899',
    bgTo: '#FACC15',
  },
  {
    id: 'inc-extra',
    name: 'الإضافي',
    group: 'income',
    iconName: 'WalletCards',
    bgFrom: '#2563EB',
    bgTo: '#22C55E',
  },
  {
    id: 'inc-other',
    name: 'أخرى',
    group: 'income',
    iconName: 'Package',
    bgFrom: '#FB923C',
    bgTo: '#F43F5E',
  },
  {
    id: 'inc-add-balance',
    name: 'إضافة رصيد',
    group: 'income',
    iconName: 'CirclePlus',
    bgFrom: '#22C55E',
    bgTo: '#FACC15',
    iconColor: '#052E16',
  },

  // ===================== الديون (DEBTS) =====================
  {
    id: 'debt-pay',
    name: 'دفع ديون و أقساط',
    subtitle: 'لإقراض جهة ما دينًا جديدًا أو تسديد دين أو أقساط عليك',
    group: 'debt',
    iconName: 'Coins',
    bgFrom: '#0284C7',
    bgTo: '#F59E0B',
  },
  {
    id: 'debt-receive',
    name: 'استلام ديون و أقساط',
    subtitle: 'لاستلام دين جديد أو تحصيل دين أو أقساط من جهة ما',
    group: 'debt',
    iconName: 'HandCoins',
    bgFrom: '#15803D',
    bgTo: '#84CC16',
  },
];

export function findFinanceCategoryVisual(
  categoryName: string,
  subCategoryName?: string,
  groupHint?: FinanceCategoryGroup
): { iconName: string; bgFrom: string; bgTo: string; iconColor?: string } {
  const pool = groupHint
    ? FINANCE_CATEGORIES.filter((c) => c.group === groupHint)
    : FINANCE_CATEGORIES;

  const searchIn = pool.length ? pool : FINANCE_CATEGORIES;

  for (const parent of searchIn) {
    if (parent.name === categoryName) {
      if (subCategoryName && parent.children) {
        const child = parent.children.find((ch) => ch.name === subCategoryName);
        if (child) {
          return { iconName: child.iconName, bgFrom: child.bgFrom, bgTo: child.bgTo, iconColor: child.iconColor };
        }
      }
      return { iconName: parent.iconName, bgFrom: parent.bgFrom, bgTo: parent.bgTo, iconColor: parent.iconColor };
    }
  }

  // Fallback across all groups if groupHint didn't match
  for (const parent of FINANCE_CATEGORIES) {
    if (parent.name === categoryName) {
      if (subCategoryName && parent.children) {
        const child = parent.children.find((ch) => ch.name === subCategoryName);
        if (child) {
          return { iconName: child.iconName, bgFrom: child.bgFrom, bgTo: child.bgTo, iconColor: child.iconColor };
        }
      }
      return { iconName: parent.iconName, bgFrom: parent.bgFrom, bgTo: parent.bgTo, iconColor: parent.iconColor };
    }
  }

  if (categoryName.includes('تحويل')) {
    return { iconName: 'ArrowLeftRight', bgFrom: '#0F766E', bgTo: '#22C55E' };
  }
  return { iconName: 'Package', bgFrom: '#334155', bgTo: '#64748B' };
}

export function FinanceCategoryBadge({
  iconName,
  bgFrom,
  bgTo,
  iconColor = '#FFFFFF',
  size = 'md',
}: {
  iconName: string;
  bgFrom: string;
  bgTo: string;
  iconColor?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const dims =
    size === 'xs'
      ? 'w-7 h-7'
      : size === 'sm'
        ? 'w-9 h-9'
        : size === 'lg'
          ? 'w-11 h-11'
          : 'w-10 h-10';
  const iconDims =
    size === 'xs'
      ? 'w-3.5 h-3.5'
      : size === 'sm'
        ? 'w-4 h-4'
        : size === 'lg'
          ? 'w-5 h-5'
          : 'w-[18px] h-[18px]';

  return (
    <span
      className={`${dims} rounded-full flex items-center justify-center shrink-0 shadow-sm ring-1 ring-black/10 dark:ring-white/15`}
      style={{
        background: `linear-gradient(135deg, ${bgFrom} 0%, ${bgTo} 100%)`,
        color: iconColor,
      }}
      aria-hidden="true"
    >
      <DynamicIcon name={iconName} className={iconDims} />
    </span>
  );
}

export interface ExpensePriorityMeta {
  id: 'essential' | 'normal' | 'leisure';
  label: string;
  faceLabel: string;
  shortDesc: string;
  recommendedRange: string;
  color: string;
  badgeClass: string;
  activeButtonClass: string;
}

export const EXPENSE_PRIORITY_META: Record<'essential' | 'normal' | 'leisure', ExpensePriorityMeta> = {
  essential: {
    id: 'essential',
    label: 'أساسي',
    faceLabel: 'وش مبسوط أخضر',
    shortDesc: 'ضروريات والتزامات لا غنى عنها',
    recommendedRange: 'المستهدف 50% – 65%',
    color: '#22C55E',
    badgeClass:
      'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35',
    activeButtonClass: 'bg-emerald-600 text-white border border-emerald-500 shadow-sm',
  },
  normal: {
    id: 'normal',
    label: 'عادي',
    faceLabel: 'وش عادي أصفر',
    shortDesc: 'مصاريف يومية وتحسينات معتادة',
    recommendedRange: 'المستهدف 20% – 30%',
    color: '#EAB308',
    badgeClass:
      'bg-yellow-500/15 text-yellow-800 dark:text-yellow-300 border border-yellow-500/40',
    activeButtonClass: 'bg-yellow-400 text-slate-950 border border-yellow-500 shadow-sm',
  },
  leisure: {
    id: 'leisure',
    label: 'ترفيهي',
    faceLabel: 'وش واو أحمر',
    shortDesc: 'رفاهية ومقاهي ومطاعم وهوايات',
    recommendedRange: 'المستهدف ≤ 20%',
    color: '#EF4444',
    badgeClass:
      'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/35',
    activeButtonClass: 'bg-rose-600 text-white border border-rose-500 shadow-sm',
  },
};

export const EXPENSE_PRIORITY_LIST: ExpensePriorityMeta[] = [
  EXPENSE_PRIORITY_META.essential,
  EXPENSE_PRIORITY_META.normal,
  EXPENSE_PRIORITY_META.leisure,
];

/**
 * Custom crisp SVG face emojis matching exact requested colors & expressions:
 * - essential (أساسي): Green happy smiling face
 * - normal (عادي): Yellow neutral/meh face
 * - leisure (ترفيهي): Red surprised "wow" face
 */
export function ExpensePriorityEmoji({
  priority,
  size = 'sm',
}: {
  priority: 'essential' | 'normal' | 'leisure';
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const px =
    size === 'xs'
      ? 'w-4 h-4'
      : size === 'sm'
        ? 'w-5 h-5'
        : size === 'lg'
          ? 'w-9 h-9'
          : 'w-6 h-6';

  if (priority === 'essential') {
    return (
      <svg
        viewBox="0 0 32 32"
        className={`${px} shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.18)]`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="prio-green" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#4ADE80" />
            <stop offset="100%" stopColor="#16A34A" />
          </linearGradient>
        </defs>
        <circle cx="16" cy="16" r="14.5" fill="url(#prio-green)" stroke="#15803D" strokeWidth="1.4" />
        {/* Happy curved eyes */}
        <path
          d="M9.5 13.5 C10.3 11.4, 12.7 11.4, 13.5 13.5"
          fill="none"
          stroke="#052E16"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M18.5 13.5 C19.3 11.4, 21.7 11.4, 22.5 13.5"
          fill="none"
          stroke="#052E16"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        {/* Wide happy smile */}
        <path
          d="M9.5 18.5 C11.4 23.2, 20.6 23.2, 22.5 18.5"
          fill="none"
          stroke="#052E16"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (priority === 'normal') {
    return (
      <svg
        viewBox="0 0 32 32"
        className={`${px} shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.18)]`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="prio-yellow" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#EAB308" />
          </linearGradient>
        </defs>
        <circle cx="16" cy="16" r="14.5" fill="url(#prio-yellow)" stroke="#CA8A04" strokeWidth="1.4" />
        {/* Neutral calm eyes */}
        <circle cx="11.2" cy="13.2" r="1.9" fill="#422006" />
        <circle cx="20.8" cy="13.2" r="1.9" fill="#422006" />
        {/* Straight "meh" horizontal mouth */}
        <line
          x1="10.5"
          y1="20.5"
          x2="21.5"
          y2="20.5"
          stroke="#422006"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // leisure (ترفيهي) — Red "wow" surprised face
  return (
    <svg
      viewBox="0 0 32 32"
      className={`${px} shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.18)]`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="prio-red" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="100%" stopColor="#DC2626" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="14.5" fill="url(#prio-red)" stroke="#B91C1C" strokeWidth="1.4" />
      {/* Raised surprised eyebrows */}
      <path d="M8.8 10.2 Q11.2 8.2 13.6 9.8" fill="none" stroke="#450A0A" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M18.4 9.8 Q20.8 8.2 23.2 10.2" fill="none" stroke="#450A0A" strokeWidth="1.6" strokeLinecap="round" />
      {/* Wide surprised eyes */}
      <circle cx="11.2" cy="13.5" r="2" fill="#450A0A" />
      <circle cx="20.8" cy="13.5" r="2" fill="#450A0A" />
      {/* Open "O" wow mouth */}
      <ellipse cx="16" cy="21.2" rx="3.4" ry="4.2" fill="#450A0A" />
    </svg>
  );
}

export function ExpensePriorityBadge({
  priority,
  compact = false,
}: {
  priority: 'essential' | 'normal' | 'leisure';
  compact?: boolean;
}) {
  const meta = EXPENSE_PRIORITY_META[priority];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-lg font-bold shrink-0 ${meta.badgeClass} ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      }`}
    >
      <ExpensePriorityEmoji priority={priority} size={compact ? 'xs' : 'sm'} />
      <span>{meta.label}</span>
    </span>
  );
}
