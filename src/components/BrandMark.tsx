import React from 'react';
import {
  AlarmClock,
  Apple,
  Archive,
  ArrowLeftRight,
  Baby,
  Ban,
  Banknote,
  BanknoteArrowDown,
  BedDouble,
  Bike,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  BookOpenText,
  Brain,
  Briefcase,
  Building2,
  Bus,
  Calendar,
  CandyOff,
  CheckSquare,
  CigaretteOff,
  CircleParking,
  CirclePlus,
  Code2,
  Coffee,
  Coins,
  Compass,
  CreditCard,
  CupSoda,
  Droplets,
  Dumbbell,
  Film,
  Flame,
  FolderKanban,
  Footprints,
  Fuel,
  Gamepad2,
  Gift,
  Globe,
  GraduationCap,
  Hammer,
  HandCoins,
  HandHeart,
  HandHelping,
  Headphones,
  Heart,
  HeartHandshake,
  HeartPulse,
  Home,
  KeyRound,
  Landmark,
  Languages,
  Layers,
  Leaf,
  Lightbulb,
  Medal,
  Moon,
  MoonStar,
  Music,
  NotebookPen,
  Package,
  Palette,
  PawPrint,
  PenLine,
  Phone,
  PhoneOff,
  PiggyBank,
  Pill,
  Plane,
  Receipt,
  ReceiptText,
  RefreshCw,
  Rocket,
  Salad,
  Scissors,
  Settings,
  Shield,
  ShieldBan,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Smartphone,
  Smile,
  Sparkles,
  Star,
  Stethoscope,
  Sun,
  SunDim,
  Sunrise,
  Sunset,
  Tag,
  Target,
  Terminal,
  Timer,
  TrendingUp,
  Trophy,
  Tv,
  Users,
  Utensils,
  Wallet,
  WalletCards,
  Watch,
  Wifi,
  Wrench,
  Zap,
  Car,
} from 'lucide-react';

export function HzLogoMark({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="11" fill="url(#hz-bg)" />
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="10"
        style={{ stroke: 'var(--hz-accent-tint, #0ea5e9)' }}
        strokeOpacity="0.65"
        strokeWidth="1.4"
      />
      <path
        d="M11 12V28M11 20H19M19 12V28"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M22.5 13H30L22.5 27H30"
        style={{ stroke: 'var(--hz-accent-tint, #38BDF8)' }}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="30" cy="13" r="1.8" fill="#FFFFFF" fillOpacity="0.9" />
      <defs>
        <linearGradient id="hz-bg" x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop style={{ stopColor: 'color-mix(in srgb, var(--hz-accent-tint, #0ea5e9) 34%, #0f172a)' }} />
          <stop offset="0.65" style={{ stopColor: 'color-mix(in srgb, var(--hz-accent-tint, #0ea5e9) 22%, #090d1a)' }} />
          <stop offset="1" style={{ stopColor: '#090d1a' }} />
        </linearGradient>
      </defs>
    </svg>
  );
}

function PrayerMat({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
    className={className} aria-hidden="true">
    <rect x="4" y="3" width="16" height="17" rx="2" />
    <path d="M8 16v-4l4-5 4 5v4zM7 20v2m5-2v2m5-2v2" />
  </svg>;
}

function PrayerBeads({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
    className={className} aria-hidden="true">
    <circle cx="12" cy="4" r="1.65" /><circle cx="7" cy="6" r="1.65" /><circle cx="5" cy="11" r="1.65" />
    <circle cx="7" cy="16" r="1.65" /><circle cx="12" cy="18" r="1.65" /><circle cx="17" cy="16" r="1.65" />
    <circle cx="19" cy="11" r="1.65" /><circle cx="17" cy="6" r="1.65" /><path d="m12 20-1 3m1-3 1 3" />
  </svg>;
}

export const ICON_REGISTRY: Record<
  string,
  { labelAr: string; keywords: string; group?: 'habits' | 'avoid' | 'finance' | 'general'; Icon: React.ComponentType<{ className?: string }> }
> = {
  PrayerMat: { labelAr: 'سجادة صلاة', keywords: 'prayer صلاة سجادة ركعة قيام', group: 'habits', Icon: PrayerMat },
  PrayerBeads: { labelAr: 'سبحة وذكر', keywords: 'dhikr beads ذكر اذكار أذكار استغفار تسبيح سبحة', group: 'habits', Icon: PrayerBeads },
  BookOpenText: { labelAr: 'تلاوة القرآن', keywords: 'quran قرآن قران تلاوة ورد مصحف', group: 'habits', Icon: BookOpenText },
  BookOpenCheck: { labelAr: 'حفظ ومراجعة القرآن', keywords: 'quran memorize قرآن قران حفظ مراجعة', group: 'habits', Icon: BookOpenCheck },
  SunDim: { labelAr: 'وقت العصر', keywords: 'afternoon asr صلاة العصر', group: 'habits', Icon: SunDim },
  Sunset: { labelAr: 'غروب ومغرب', keywords: 'sunset maghrib غروب مغرب مساء', group: 'habits', Icon: Sunset },
  MoonStar: { labelAr: 'ليل وعشاء', keywords: 'night isha صلاة عشاء ليل', group: 'habits', Icon: MoonStar },

  // Habits & Wellness
  BookOpen: { labelAr: 'قراءة وكتاب', keywords: 'read book قراءة مكتبة كتاب', group: 'habits', Icon: BookOpen },
  Droplets: { labelAr: 'مياه', keywords: 'water drink ماء مياه ترطيب', group: 'habits', Icon: Droplets },
  Dumbbell: { labelAr: 'تمرين رياضي', keywords: 'gym workout رياضة تمرين حديد', group: 'habits', Icon: Dumbbell },
  Footprints: { labelAr: 'مشي وخطوات', keywords: 'walk steps مشي خطوات جري', group: 'habits', Icon: Footprints },
  Bike: { labelAr: 'دراجة ولياقة', keywords: 'bike cycling دراجة رياضة', group: 'habits', Icon: Bike },
  HeartPulse: { labelAr: 'صحة ونبض', keywords: 'health pulse صحة رياضة نبض', group: 'habits', Icon: HeartPulse },
  Moon: { labelAr: 'نوم وهدوء', keywords: 'sleep night نوم ليل سهر', group: 'habits', Icon: Moon },
  BedDouble: { labelAr: 'نوم مبكر', keywords: 'bed sleep سرير نوم', group: 'habits', Icon: BedDouble },
  Sun: { labelAr: 'شمس وصباح', keywords: 'sun morning شمس صباح نشاط', group: 'habits', Icon: Sun },
  Sunrise: { labelAr: 'استيقاظ مبكر', keywords: 'sunrise dawn فجر استيقاظ', group: 'habits', Icon: Sunrise },
  AlarmClock: { labelAr: 'منبه والتزام', keywords: 'alarm time منبه وقت', group: 'habits', Icon: AlarmClock },
  Apple: { labelAr: 'غذاء صحي', keywords: 'apple fruit فاكهة أكل صحي', group: 'habits', Icon: Apple },
  Salad: { labelAr: 'وجبة صحية', keywords: 'salad diet سلطة دايت غذاء', group: 'habits', Icon: Salad },
  Brain: { labelAr: 'تركيز وتفكير', keywords: 'brain mind عقل تركيز ذكاء', group: 'habits', Icon: Brain },
  Languages: { labelAr: 'لغات', keywords: 'language german لغات ألماني إنجليزي', group: 'habits', Icon: Languages },
  Code2: { labelAr: 'برمجة', keywords: 'code programming برمجة تطوير', group: 'habits', Icon: Code2 },
  Terminal: { labelAr: 'تطوير ولينكس', keywords: 'terminal linux كود لينكس', group: 'habits', Icon: Terminal },
  PenLine: { labelAr: 'كتابة وتدوين', keywords: 'write journal كتابة تدوين يوميات', group: 'habits', Icon: PenLine },
  NotebookPen: { labelAr: 'ملاحظات وتلخيص', keywords: 'notes summary ملاحظات تلخيص', group: 'habits', Icon: NotebookPen },
  Headphones: { labelAr: 'بودكاست واستماع', keywords: 'podcast audio بودكاست استماع', group: 'habits', Icon: Headphones },
  Music: { labelAr: 'موسيقى وصوتيات', keywords: 'music audio موسيقى صوتيات', group: 'habits', Icon: Music },
  Leaf: { labelAr: 'تأمل وطبيعة', keywords: 'leaf meditation تأمل هدوء طبيعة', group: 'habits', Icon: Leaf },
  Smile: { labelAr: 'امتنان وسعادة', keywords: 'smile gratitude امتنان مزاج سعادة', group: 'habits', Icon: Smile },
  Flame: { labelAr: 'سلسلة وحماس', keywords: 'streak fire حماس سلسلة نار', group: 'habits', Icon: Flame },
  Medal: { labelAr: 'إنجاز وميدالية', keywords: 'medal achieve إنجاز ميدالية', group: 'habits', Icon: Medal },
  Star: { labelAr: 'تميّز', keywords: 'star نجمة تميز', group: 'habits', Icon: Star },
  Trophy: { labelAr: 'هدف وبطولة', keywords: 'trophy reward مكافأة فوز بطولة', group: 'habits', Icon: Trophy },
  Target: { labelAr: 'هدف وتركيز', keywords: 'target goal هدف تركيز', group: 'habits', Icon: Target },
  Timer: { labelAr: 'مؤقت تركيز', keywords: 'focus pomodoro تركيز مؤقت', group: 'habits', Icon: Timer },
  Sparkles: { labelAr: 'إبداع وعناية', keywords: 'creative clean إبداع ترتيب', group: 'habits', Icon: Sparkles },

  // Abstinence / Quit / Avoid Habits
  Ban: { labelAr: 'منع وتجنّب', keywords: 'ban quit avoid منع امتناع تجنب', group: 'avoid', Icon: Ban },
  ShieldBan: { labelAr: 'حماية وامتناع', keywords: 'shield ban block حماية منع امتناع', group: 'avoid', Icon: ShieldBan },
  CandyOff: { labelAr: 'منع السكر والحلويات', keywords: 'no sugar candy سكر حلويات منع', group: 'avoid', Icon: CandyOff },
  CigaretteOff: { labelAr: 'منع التدخين', keywords: 'no smoking cigarette تدخين سجاير منع', group: 'avoid', Icon: CigaretteOff },
  PhoneOff: { labelAr: 'منع الهاتف والسوشيال', keywords: 'no phone social هاتف سوشيال صيام رقمي', group: 'avoid', Icon: PhoneOff },
  CupSoda: { labelAr: 'منع الغازيات والكافيين', keywords: 'soda caffeine coffee غازيات كافيين قهوة', group: 'avoid', Icon: CupSoda },
  ShieldCheck: { labelAr: 'انضباط وتأمين', keywords: 'shield discipline انضباط تأمين حماية', group: 'avoid', Icon: ShieldCheck },

  // Finances & Masarif Categories
  ArrowLeftRight: { labelAr: 'تحويل رصيد', keywords: 'transfer تحويل رصيد', group: 'finance', Icon: ArrowLeftRight },
  BanknoteArrowDown: { labelAr: 'سحب رصيد ونقدي', keywords: 'withdraw cash سحب نقدي رصيد', group: 'finance', Icon: BanknoteArrowDown },
  Utensils: { labelAr: 'غذاء ومطاعم', keywords: 'food restaurant غذاء طعام مطاعم', group: 'finance', Icon: Utensils },
  Coffee: { labelAr: 'مقاهي وقهوة', keywords: 'coffee cafe مقاهي قهوة كافيه', group: 'finance', Icon: Coffee },
  Car: { labelAr: 'مواصلات وسيارة', keywords: 'car transport مواصلات سيارة', group: 'finance', Icon: Car },
  Fuel: { labelAr: 'بنزين ووقود', keywords: 'fuel gas بنزين وقود', group: 'finance', Icon: Fuel },
  Wrench: { labelAr: 'صيانة', keywords: 'maintenance repair صيانة تصليح', group: 'finance', Icon: Wrench },
  CircleParking: { labelAr: 'جراج وموقف', keywords: 'parking garage جراج ركن', group: 'finance', Icon: CircleParking },
  Bus: { labelAr: 'أجرة ومواصلات عامة', keywords: 'bus taxi fare أجرة مواصلات', group: 'finance', Icon: Bus },
  ReceiptText: { labelAr: 'فواتير ورسوم', keywords: 'bills invoice فواتير رسوم اشتراكات', group: 'finance', Icon: ReceiptText },
  Receipt: { labelAr: 'إيصال واشتراك', keywords: 'receipt subscription اشتراك فاتورة', group: 'finance', Icon: Receipt },
  Zap: { labelAr: 'كهرباء وطاقة', keywords: 'electricity power كهرباء طاقة', group: 'finance', Icon: Zap },
  Wifi: { labelAr: 'إنترنت', keywords: 'internet wifi إنترنت نت', group: 'finance', Icon: Wifi },
  Phone: { labelAr: 'اتصالات وهاتف', keywords: 'phone telecom اتصالات موبايل', group: 'finance', Icon: Phone },
  KeyRound: { labelAr: 'إيجار وسكن', keywords: 'rent key home إيجار سكن بيت', group: 'finance', Icon: KeyRound },
  Tv: { labelAr: 'تلفاز وترفيه', keywords: 'tv entertainment تلفاز ترفيه', group: 'finance', Icon: Tv },
  Baby: { labelAr: 'أطفال وأسرة', keywords: 'kids baby أطفال أسرة', group: 'finance', Icon: Baby },
  Hammer: { labelAr: 'صيانة منزلية', keywords: 'home repair صيانة منزلية', group: 'finance', Icon: Hammer },
  HandHelping: { labelAr: 'خدمات', keywords: 'services خدمات', group: 'finance', Icon: HandHelping },
  PawPrint: { labelAr: 'حيوانات أليفة', keywords: 'pets حيوانات أليفة', group: 'finance', Icon: PawPrint },
  GraduationCap: { labelAr: 'تعليم ودورات', keywords: 'education courses تعليم دراسة دورات', group: 'finance', Icon: GraduationCap },
  TrendingUp: { labelAr: 'استثمار ونمو', keywords: 'investment growth استثمار أسهم', group: 'finance', Icon: TrendingUp },
  Gamepad2: { labelAr: 'ألعاب', keywords: 'games gaming ألعاب ترفيه', group: 'finance', Icon: Gamepad2 },
  Film: { labelAr: 'أفلام وصوتيات', keywords: 'movies audio أفلام سينما صوتيات', group: 'finance', Icon: Film },
  HandHeart: { labelAr: 'تبرعات وصدقة', keywords: 'charity donation تبرعات صدقة زكاة', group: 'finance', Icon: HandHeart },
  HeartHandshake: { labelAr: 'زكاة وتكافل', keywords: 'zakat charity زكاة صدقة مساعدة', group: 'finance', Icon: HeartHandshake },
  Gift: { labelAr: 'هدايا', keywords: 'gift هدايا هدية', group: 'finance', Icon: Gift },
  Stethoscope: { labelAr: 'أطباء وعيادات', keywords: 'doctor medical أطباء دكتور صحة', group: 'finance', Icon: Stethoscope },
  Pill: { labelAr: 'أدوية وصيدلية', keywords: 'medicine pharmacy أدوية صيدلية', group: 'finance', Icon: Pill },
  Scissors: { labelAr: 'عناية شخصية', keywords: 'personal care عناية شخصية حلاقة', group: 'finance', Icon: Scissors },
  ShoppingBag: { labelAr: 'تسوق ومشتريات', keywords: 'shopping تسوق مشتريات', group: 'finance', Icon: ShoppingBag },
  Watch: { labelAr: 'إكسسوارات وساعات', keywords: 'accessories watch اكسسوارات ساعة', group: 'finance', Icon: Watch },
  Shirt: { labelAr: 'ملابس', keywords: 'clothes shirt ملابس لبس', group: 'finance', Icon: Shirt },
  Smartphone: { labelAr: 'إلكترونيات وأجهزة', keywords: 'electronics phone الكترونيات أجهزة', group: 'finance', Icon: Smartphone },
  Plane: { labelAr: 'سفر ورحلات', keywords: 'travel flight سفر طيران رحلة', group: 'finance', Icon: Plane },
  Package: { labelAr: 'أخرى ومنوعات', keywords: 'other misc أخرى منوعات', group: 'finance', Icon: Package },
  Tag: { labelAr: 'مبيعات وعروض', keywords: 'sales tag مبيعات عروض', group: 'finance', Icon: Tag },
  WalletCards: { labelAr: 'دخل إضافي ومحافظ', keywords: 'extra wallet إضافي محفظة', group: 'finance', Icon: WalletCards },
  CirclePlus: { labelAr: 'إضافة رصيد', keywords: 'add balance إضافة رصيد', group: 'finance', Icon: CirclePlus },
  Coins: { labelAr: 'دفع ديون وأقساط', keywords: 'debt pay coins ديون أقساط دفع', group: 'finance', Icon: Coins },
  HandCoins: { labelAr: 'استلام ديون وأقساط', keywords: 'debt receive coins استلام تحصيل ديون', group: 'finance', Icon: HandCoins },

  // General & PARA / System
  Layers: { labelAr: 'طبقات ومشاريع', keywords: 'layers project work نظام طبقات', group: 'general', Icon: Layers },
  Compass: { labelAr: 'بوصلة واتجاه', keywords: 'compass direction بوصلة اتجاه', group: 'general', Icon: Compass },
  Wallet: { labelAr: 'محفظة ومال', keywords: 'wallet money مال محفظة', group: 'general', Icon: Wallet },
  RefreshCw: { labelAr: 'مزامنة وتكرار', keywords: 'sync refresh مزامنة', group: 'general', Icon: RefreshCw },
  Palette: { labelAr: 'تصميم وألوان', keywords: 'design palette تصميم فن', group: 'general', Icon: Palette },
  BookMarked: { labelAr: 'مرجع وكتاب', keywords: 'book resource مرجع كتب', group: 'general', Icon: BookMarked },
  Archive: { labelAr: 'أرشيف', keywords: 'archive أرشيف حفظ', group: 'general', Icon: Archive },
  Landmark: { labelAr: 'بنك', keywords: 'bank حساب بنك', group: 'general', Icon: Landmark },
  Banknote: { labelAr: 'نقد وراتب', keywords: 'cash salary كاش نقد راتب', group: 'general', Icon: Banknote },
  CreditCard: { labelAr: 'بطاقة بنكية', keywords: 'card بطاقة دفع', group: 'general', Icon: CreditCard },
  PiggyBank: { labelAr: 'ادخار', keywords: 'savings ادخار صندوق', group: 'general', Icon: PiggyBank },
  Rocket: { labelAr: 'إطلاق ونمو', keywords: 'rocket launch إطلاق مشروع', group: 'general', Icon: Rocket },
  Briefcase: { labelAr: 'عمل ومهنة', keywords: 'work job عمل شغل', group: 'general', Icon: Briefcase },
  Building2: { labelAr: 'شركة ومكتب', keywords: 'office company مكتب شركة', group: 'general', Icon: Building2 },
  Lightbulb: { labelAr: 'أفكار', keywords: 'idea أفكار ابتكار', group: 'general', Icon: Lightbulb },
  Globe: { labelAr: 'عالم وسفر', keywords: 'globe travel سفر عالم', group: 'general', Icon: Globe },
  Heart: { labelAr: 'علاقات وعائلة', keywords: 'family love عائلة علاقات', group: 'general', Icon: Heart },
  Shield: { labelAr: 'أمان وخصوصية', keywords: 'security shield أمان خصوصية', group: 'general', Icon: Shield },
  Home: { labelAr: 'الأسرة والمنزل', keywords: 'home family أسرة منزل بيت', group: 'general', Icon: Home },
  CheckSquare: { labelAr: 'مهام', keywords: 'tasks مهام', group: 'general', Icon: CheckSquare },
  Calendar: { labelAr: 'تقويم', keywords: 'calendar تقويم', group: 'general', Icon: Calendar },
  FolderKanban: { labelAr: 'تنظيم PARA', keywords: 'para projects', group: 'general', Icon: FolderKanban },
  Users: { labelAr: 'علاقات وأسرة', keywords: 'people contacts علاقات أسرة', group: 'general', Icon: Users },
  Settings: { labelAr: 'إعدادات', keywords: 'settings إعدادات', group: 'general', Icon: Settings },
};

export function DynamicIcon({ name, className = 'w-5 h-5' }: { name: string; className?: string }) {
  const entry = ICON_REGISTRY[name] ?? ICON_REGISTRY.Layers;
  const IconComp = entry.Icon;
  return <IconComp className={className} />;
}

/**
 * Safe lightweight Markdown renderer supporting headings, lists, blockquotes, bold, inline code,
 * and clickable [[WikiLinks]]. Never uses dangerouslySetInnerHTML.
 */
export function MarkdownPreview({
  content,
  onWikiLinkClick,
}: {
  content: string;
  onWikiLinkClick?: (title: string) => void;
}) {
  const lines = content.split('\n');

  const renderInline = (text: string) => {
    const tokens = text.split(/(\[\[[^\]]+\]\]|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
    return tokens.map((tok, idx) => {
      if (tok.startsWith('[[') && tok.endsWith(']]')) {
        const target = tok.slice(2, -2);
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onWikiLinkClick?.(target)}
            className="inline font-medium text-sky-600 dark:text-sky-400 underline decoration-sky-500/40 underline-offset-4 hover:text-sky-500 transition-colors"
          >
            {target}
          </button>
        );
      }
      if (tok.startsWith('**') && tok.endsWith('**')) {
        return (
          <strong key={idx} className="font-semibold text-slate-900 dark:text-white">
            {tok.slice(2, -2)}
          </strong>
        );
      }
      if (tok.startsWith('`') && tok.endsWith('`')) {
        return (
          <code
            key={idx}
            className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-sky-700 dark:text-sky-300 font-mono text-[0.85em]"
          >
            {tok.slice(1, -1)}
          </code>
        );
      }
      if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
        return (
          <em key={idx} className="italic text-slate-700 dark:text-slate-300">
            {tok.slice(1, -1)}
          </em>
        );
      }
      return <React.Fragment key={idx}>{tok}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={i} className="text-sm font-semibold text-slate-900 dark:text-slate-100 pt-1">
              {renderInline(trimmed.slice(4))}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={i} className="text-base font-bold text-slate-900 dark:text-white pt-1.5">
              {renderInline(trimmed.slice(3))}
            </h3>
          );
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h2 key={i} className="text-lg font-bold text-slate-900 dark:text-white">
              {renderInline(trimmed.slice(2))}
            </h2>
          );
        }
        if (trimmed.startsWith('> ')) {
          return (
            <blockquote
              key={i}
              className="px-3.5 py-2 rounded-lg bg-sky-500/8 dark:bg-sky-500/10 border border-sky-500/20 text-slate-800 dark:text-slate-200"
            >
              {renderInline(trimmed.slice(2))}
            </blockquote>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
          return (
            <div key={i} className="flex items-start gap-2 pr-1">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
              <span>{renderInline(trimmed.slice(2))}</span>
            </div>
          );
        }
        if (/^\d+\.\s/.test(trimmed)) {
          return (
            <div key={i} className="pr-1">
              {renderInline(trimmed)}
            </div>
          );
        }
        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}
