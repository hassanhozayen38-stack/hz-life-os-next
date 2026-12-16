import type { CardNetworkId, WalletItem } from '../types/lifeos';
import {
  findInstitutionById,
  isCardNetworkId,
  isCardWallet,
  resolveWalletIssuer,
  resolveWalletNetwork,
  walletDefaultColor,
} from './wallets';

export type CardPattern = 'waves' | 'geometric' | 'mesh' | 'ribbon' | 'carbon' | 'rings' | 'minimal';
export type CardFinish = 'matte' | 'metallic' | 'glossy' | 'dark-metal';

export interface CardDesign {
  id: string;
  label: string;
  subtitle: string;
  issuerId?: string;
  bg: [string, string, string];
  accent: string;
  pattern: CardPattern;
  finish: CardFinish;
  textTone: 'light' | 'dark';
  showChip: boolean;
  defaultNetwork?: CardNetworkId;
}

export const CARD_ACCENT_SWATCHES = [
  '#10b981',
  '#0ea5e9',
  '#6366f1',
  '#d946ef',
  '#f43f5e',
  '#f59e0b',
  '#eab308',
  '#14b8a6',
  '#e2e8f0',
  '#fb923c',
];

const SPECIFIC_CARD_DESIGNS: CardDesign[] = [
  // NBE — البنك الأهلي المصري
  {
    id: 'nbe-classic',
    label: 'الأهلي كلاسيك أخضر',
    subtitle: 'CLASSIC',
    issuerId: 'nbe',
    bg: ['#065f3c', '#043c27', '#08271b'],
    accent: '#f59e0b',
    pattern: 'waves',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },
  {
    id: 'nbe-meeza',
    label: 'الأهلي ميزة (Meeza)',
    subtitle: 'MEEZA',
    issuerId: 'nbe',
    bg: ['#0a6c44', '#0b4e3c', '#18332c'],
    accent: '#34d399',
    pattern: 'geometric',
    finish: 'matte',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'meeza',
  },
  {
    id: 'nbe-gold',
    label: 'الأهلي الذهبي (Gold)',
    subtitle: 'GOLD',
    issuerId: 'nbe',
    bg: ['#b88a28', '#7a5612', '#3a2707'],
    accent: '#fde047',
    pattern: 'ribbon',
    finish: 'metallic',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },
  {
    id: 'nbe-platinum',
    label: 'الأهلي بلاتينيوم',
    subtitle: 'PLATINUM',
    issuerId: 'nbe',
    bg: ['#334155', '#1e293b', '#0f172a'],
    accent: '#34d399',
    pattern: 'mesh',
    finish: 'metallic',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },
  {
    id: 'nbe-world',
    label: 'الأهلي World Elite',
    subtitle: 'WORLD',
    issuerId: 'nbe',
    bg: ['#18181b', '#09090b', '#052e16'],
    accent: '#facc15',
    pattern: 'carbon',
    finish: 'dark-metal',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },

  // Banque Misr — بنك مصر
  {
    id: 'misr-classic',
    label: 'بنك مصر كلاسيك عنابي',
    subtitle: 'BM CLASSIC',
    issuerId: 'misr',
    bg: ['#8f172b', '#5c0e1c', '#2d070e'],
    accent: '#f59e0b',
    pattern: 'ribbon',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },
  {
    id: 'misr-gold',
    label: 'بنك مصر الذهبي (BM Gold)',
    subtitle: 'BM GOLD',
    issuerId: 'misr',
    bg: ['#8b6914', '#5c4309', '#2b1d04'],
    accent: '#fbbf24',
    pattern: 'waves',
    finish: 'metallic',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },
  {
    id: 'misr-titanium',
    label: 'بنك مصر تيتانيوم',
    subtitle: 'TITANIUM',
    issuerId: 'misr',
    bg: ['#475569', '#273244', '#111827'],
    accent: '#f43f5e',
    pattern: 'geometric',
    finish: 'metallic',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },
  {
    id: 'misr-go',
    label: 'بنك مصر Go للشباب',
    subtitle: 'BM GO',
    issuerId: 'misr',
    bg: ['#b91c1c', '#7c1438', '#1e1b4b'],
    accent: '#fb923c',
    pattern: 'rings',
    finish: 'matte',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'meeza',
  },
  {
    id: 'misr-world',
    label: 'بنك مصر World أسود',
    subtitle: 'WORLD',
    issuerId: 'misr',
    bg: ['#18181b', '#1c0f14', '#09090b'],
    accent: '#fbbf24',
    pattern: 'carbon',
    finish: 'dark-metal',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },

  // CIB — البنك التجاري الدولي
  {
    id: 'cib-prime',
    label: 'CIB Prime أزرق',
    subtitle: 'PRIME',
    issuerId: 'cib',
    bg: ['#1d4ed8', '#133185', '#0a1b4d'],
    accent: '#38bdf8',
    pattern: 'waves',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },
  {
    id: 'cib-plus',
    label: 'CIB Plus تيتانيوم',
    subtitle: 'PLUS',
    issuerId: 'cib',
    bg: ['#0f3d75', '#0e284d', '#09162b'],
    accent: '#fb923c',
    pattern: 'geometric',
    finish: 'metallic',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },
  {
    id: 'cib-wealth',
    label: 'CIB Wealth ذهبي',
    subtitle: 'WEALTH',
    issuerId: 'cib',
    bg: ['#1e293b', '#0f172a', '#020617'],
    accent: '#f59e0b',
    pattern: 'mesh',
    finish: 'dark-metal',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },
  {
    id: 'cib-private',
    label: 'CIB Private بلاك',
    subtitle: 'PRIVATE',
    issuerId: 'cib',
    bg: ['#111827', '#09090b', '#030712'],
    accent: '#94a3b8',
    pattern: 'carbon',
    finish: 'dark-metal',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },

  // AlexBank — بنك الإسكندرية
  {
    id: 'alex-inspire',
    label: 'الإسكندرية Inspire برتقالي',
    subtitle: 'INSPIRE',
    issuerId: 'alex',
    bg: ['#ea580c', '#c2410c', '#431407'],
    accent: '#fde047',
    pattern: 'waves',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },
  {
    id: 'alex-youth',
    label: 'الإسكندرية Youth للشباب',
    subtitle: 'YOUTH',
    issuerId: 'alex',
    bg: ['#f97316', '#0f766e', '#134e4a'],
    accent: '#2dd4bf',
    pattern: 'rings',
    finish: 'matte',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },
  {
    id: 'alex-gold',
    label: 'الإسكندرية الذهبي',
    subtitle: 'GOLD',
    issuerId: 'alex',
    bg: ['#b45309', '#78350f', '#291506'],
    accent: '#fbbf24',
    pattern: 'ribbon',
    finish: 'metallic',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },
  {
    id: 'alex-platinum',
    label: 'الإسكندرية بلاتينيوم',
    subtitle: 'PLATINUM',
    issuerId: 'alex',
    bg: ['#1e293b', '#334155', '#0f172a'],
    accent: '#fb923c',
    pattern: 'mesh',
    finish: 'metallic',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },

  // QNB مصر
  {
    id: 'qnb-classic',
    label: 'QNB كلاسيك عنابي',
    subtitle: 'CLASSIC',
    issuerId: 'qnb',
    bg: ['#7c153b', '#4c0b24', '#260512'],
    accent: '#f472b6',
    pattern: 'geometric',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },
  {
    id: 'qnb-first',
    label: 'QNB First بلاك',
    subtitle: 'QNB FIRST',
    issuerId: 'qnb',
    bg: ['#1c1917', '#3b0a1d', '#09090b'],
    accent: '#fbbf24',
    pattern: 'carbon',
    finish: 'dark-metal',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },
  {
    id: 'qnb-bebasata',
    label: 'QNB ببساطة (Bebasata)',
    subtitle: 'BEBASATA',
    issuerId: 'qnb',
    bg: ['#0284c7', '#4f46e5', '#1e1b4b'],
    accent: '#38bdf8',
    pattern: 'rings',
    finish: 'matte',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },

  // AAIB — العربي الأفريقي
  {
    id: 'aaib-emerald',
    label: 'AAIB إميرالد أخضر',
    subtitle: 'EMERALD',
    issuerId: 'aaib',
    bg: ['#00665c', '#00423c', '#022320'],
    accent: '#2dd4bf',
    pattern: 'waves',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },
  {
    id: 'aaib-titanium',
    label: 'AAIB تيتانيوم',
    subtitle: 'TITANIUM',
    issuerId: 'aaib',
    bg: ['#334155', '#1e293b', '#0a2e2a'],
    accent: '#34d399',
    pattern: 'mesh',
    finish: 'metallic',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },

  // HSBC مصر
  {
    id: 'hsbc-classic',
    label: 'HSBC كلاسيك أحمر',
    subtitle: 'HSBC',
    issuerId: 'hsbc',
    bg: ['#b91c1c', '#7f1d1d', '#1c1917'],
    accent: '#f87171',
    pattern: 'geometric',
    finish: 'matte',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },
  {
    id: 'hsbc-premier',
    label: 'HSBC Premier أسود',
    subtitle: 'PREMIER',
    issuerId: 'hsbc',
    bg: ['#18181b', '#27272a', '#09090b'],
    accent: '#ef4444',
    pattern: 'carbon',
    finish: 'dark-metal',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },

  // Mashreq — المشرق (Neo)
  {
    id: 'mashreq-neo',
    label: 'المشرق NEO برتقالي',
    subtitle: 'MASHREQ NEO',
    issuerId: 'mashreq',
    bg: ['#ea580c', '#c2410c', '#18181b'],
    accent: '#fb923c',
    pattern: 'rings',
    finish: 'matte',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },

  // EG Bank — MINT
  {
    id: 'egbank-mint',
    label: 'EG Bank MINT للشباب',
    subtitle: 'MINT',
    issuerId: 'egbank',
    bg: ['#0d9488', '#0f766e', '#042f2e'],
    accent: '#5eead4',
    pattern: 'rings',
    finish: 'matte',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },

  // === Egyptian Fintech, Prepaid & Financing Companies ===
  // Telda — تيلدا
  {
    id: 'telda-black',
    label: 'تيلدا أسود (Telda Black)',
    subtitle: 'TELDA',
    issuerId: 'telda',
    bg: ['#111114', '#18181b', '#050507'],
    accent: '#22c55e',
    pattern: 'minimal',
    finish: 'dark-metal',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },
  {
    id: 'telda-classic',
    label: 'تيلدا كلاسيك أبيض / فضي',
    subtitle: 'TELDA STANDARD',
    issuerId: 'telda',
    bg: ['#f8fafc', '#e2e8f0', '#cbd5e1'],
    accent: '#0f172a',
    pattern: 'minimal',
    finish: 'matte',
    textTone: 'dark',
    showChip: true,
    defaultNetwork: 'mastercard',
  },
  {
    id: 'telda-neon',
    label: 'تيلدا نيون أخضر (Plus)',
    subtitle: 'TELDA PLUS',
    issuerId: 'telda',
    bg: ['#064e3b', '#052e16', '#09090b'],
    accent: '#4ade80',
    pattern: 'mesh',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },
  {
    id: 'telda-purple',
    label: 'تيلدا بنفسجي (Premium)',
    subtitle: 'TELDA PREMIUM',
    issuerId: 'telda',
    bg: ['#581c87', '#3b0764', '#0f0720'],
    accent: '#c084fc',
    pattern: 'waves',
    finish: 'metallic',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },

  // Klivvr — كليفر
  {
    id: 'klivvr-black',
    label: 'كليفر أسود (Klivvr Black)',
    subtitle: 'KLIVVR',
    issuerId: 'klivvr',
    bg: ['#0f172a', '#1e293b', '#020617'],
    accent: '#38bdf8',
    pattern: 'geometric',
    finish: 'dark-metal',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },
  {
    id: 'klivvr-prism',
    label: 'كليفر أزرق متدرج',
    subtitle: 'KLIVVR PLUS',
    issuerId: 'klivvr',
    bg: ['#0284c7', '#2563eb', '#1e1b4b'],
    accent: '#7dd3fc',
    pattern: 'waves',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },

  // Lucky — لاكي
  {
    id: 'lucky-pink',
    label: 'لاكي وردي (Lucky Pink)',
    subtitle: 'LUCKY ONE',
    issuerId: 'lucky',
    bg: ['#d946ef', '#a21caf', '#4a044e'],
    accent: '#f472b6',
    pattern: 'rings',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },
  {
    id: 'lucky-dark',
    label: 'لاكي أسود (Lucky Black)',
    subtitle: 'LUCKY ONE',
    issuerId: 'lucky',
    bg: ['#18181b', '#2e1065', '#09090b'],
    accent: '#e879f9',
    pattern: 'mesh',
    finish: 'dark-metal',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },
  {
    id: 'lucky-coral',
    label: 'لاكي برتقالي (Lucky Coral)',
    subtitle: 'LUCKY',
    issuerId: 'lucky',
    bg: ['#f97316', '#db2777', '#500724'],
    accent: '#fde047',
    pattern: 'waves',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },

  // Nexta — نكستا
  {
    id: 'nexta-dark',
    label: 'نكستا أسود وتيل',
    subtitle: 'NEXTA',
    issuerId: 'nexta',
    bg: ['#0f172a', '#134e4a', '#042f2e'],
    accent: '#2dd4bf',
    pattern: 'geometric',
    finish: 'dark-metal',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },
  {
    id: 'nexta-teal',
    label: 'نكستا فيروزي',
    subtitle: 'NEXTA',
    issuerId: 'nexta',
    bg: ['#0d9488', '#0f766e', '#115e59'],
    accent: '#99f6e4',
    pattern: 'waves',
    finish: 'matte',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'mastercard',
  },

  // valU — فاليو
  {
    id: 'valu-teal',
    label: 'فاليو تيل (valU)',
    subtitle: 'VALU',
    issuerId: 'valu',
    bg: ['#0f172a', '#0f766e', '#042f2e'],
    accent: '#2dd4bf',
    pattern: 'ribbon',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },
  {
    id: 'valu-black',
    label: 'فاليو بلاك (valU Card)',
    subtitle: 'VALU CARD',
    issuerId: 'valu',
    bg: ['#111827', '#1e293b', '#030712'],
    accent: '#14b8a6',
    pattern: 'carbon',
    finish: 'dark-metal',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },

  // Fawry — فوري (الكارت الأصفر)
  {
    id: 'fawry-yellow',
    label: 'كارت فوري الأصفر (Yellow Card)',
    subtitle: 'YELLOW CARD',
    issuerId: 'fawry',
    bg: ['#facc15', '#eab308', '#ca8a04'],
    accent: '#1d4ed8',
    pattern: 'geometric',
    finish: 'glossy',
    textTone: 'dark',
    showChip: true,
    defaultNetwork: 'meeza',
  },
  {
    id: 'fawry-blue',
    label: 'فوري أزرق (myFawry)',
    subtitle: 'MYFAWRY',
    issuerId: 'fawry',
    bg: ['#1d4ed8', '#1e3a8a', '#0f172a'],
    accent: '#facc15',
    pattern: 'waves',
    finish: 'matte',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'meeza',
  },

  // Egypt Post — البريد المصري
  {
    id: 'egyptpost-easypay',
    label: 'البريد المصري EasyPay',
    subtitle: 'EASYPAY',
    issuerId: 'egyptpost',
    bg: ['#006847', '#004731', '#022c22'],
    accent: '#facc15',
    pattern: 'ribbon',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },
  {
    id: 'egyptpost-yalla',
    label: 'كارت يلا (Yalla Card)',
    subtitle: 'YALLA',
    issuerId: 'egyptpost',
    bg: ['#1e3a8a', '#0f766e', '#042f2e'],
    accent: '#34d399',
    pattern: 'rings',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
    defaultNetwork: 'visa',
  },

  // Other Financing / BNPL / Digital Companies
  {
    id: 'instapay-purple',
    label: 'إنستاباي بنفسجي',
    subtitle: 'INSTAPAY',
    issuerId: 'instapay',
    bg: ['#5b21b6', '#4c1d95', '#1e1b4b'],
    accent: '#fb923c',
    pattern: 'waves',
    finish: 'glossy',
    textTone: 'light',
    showChip: false,
  },
  {
    id: 'sympl-indigo',
    label: 'سيمبل (Sympl)',
    subtitle: 'SYMPL',
    issuerId: 'sympl',
    bg: ['#4338ca', '#312e81', '#1e1b4b'],
    accent: '#a5b4fc',
    pattern: 'minimal',
    finish: 'matte',
    textTone: 'light',
    showChip: true,
  },
  {
    id: 'souhoola-blue',
    label: 'سهولة (Souhoola)',
    subtitle: 'SOUHOOLA',
    issuerId: 'souhoola',
    bg: ['#0284c7', '#0369a1', '#082f49'],
    accent: '#38bdf8',
    pattern: 'waves',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
  },
  {
    id: 'contact-orange',
    label: 'كونتكت (Contact)',
    subtitle: 'CONTACT',
    issuerId: 'contact',
    bg: ['#ea580c', '#9a3412', '#1c1917'],
    accent: '#fb923c',
    pattern: 'geometric',
    finish: 'matte',
    textTone: 'light',
    showChip: true,
  },
  {
    id: 'aman-green',
    label: 'أمان (Aman)',
    subtitle: 'AMAN',
    issuerId: 'aman',
    bg: ['#15803d', '#166534', '#052e16'],
    accent: '#4ade80',
    pattern: 'ribbon',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
  },
  {
    id: 'forsa-amber',
    label: 'فرصة (Forsa)',
    subtitle: 'FORSA',
    issuerId: 'forsa',
    bg: ['#ea580c', '#c2410c', '#451a03'],
    accent: '#fde047',
    pattern: 'rings',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
  },
  {
    id: 'shahry-blue',
    label: 'شهري (Shahry)',
    subtitle: 'SHAHRY',
    issuerId: 'shahry',
    bg: ['#2563eb', '#1d4ed8', '#172554'],
    accent: '#60a5fa',
    pattern: 'mesh',
    finish: 'glossy',
    textTone: 'light',
    showChip: true,
  },
  {
    id: 'premium-navy',
    label: 'بريميوم كارد (Premium)',
    subtitle: 'PREMIUM CARD',
    issuerId: 'premium',
    bg: ['#1e3a8a', '#172554', '#020617'],
    accent: '#fbbf24',
    pattern: 'carbon',
    finish: 'dark-metal',
    textTone: 'light',
    showChip: true,
  },

  // Mobile Wallets
  {
    id: 'vodafone-red',
    label: 'فودافون كاش أحمر',
    subtitle: 'VODAFONE CASH',
    issuerId: 'vodafone',
    bg: ['#dc2626', '#991b1b', '#450a0a'],
    accent: '#fca5a5',
    pattern: 'rings',
    finish: 'glossy',
    textTone: 'light',
    showChip: false,
  },
  {
    id: 'orange-flame',
    label: 'أورنج كاش برتقالي',
    subtitle: 'ORANGE CASH',
    issuerId: 'orange',
    bg: ['#f97316', '#c2410c', '#1c1917'],
    accent: '#fdba74',
    pattern: 'geometric',
    finish: 'matte',
    textTone: 'light',
    showChip: false,
  },
  {
    id: 'etisalat-crimson',
    label: 'e& Cash قرمزي',
    subtitle: 'E& CASH',
    issuerId: 'etisalat',
    bg: ['#be123c', '#881337', '#2c0612'],
    accent: '#fda4af',
    pattern: 'waves',
    finish: 'glossy',
    textTone: 'light',
    showChip: false,
  },
  {
    id: 'we-violet',
    label: 'WE Pay بنفسجي',
    subtitle: 'WE PAY',
    issuerId: 'we',
    bg: ['#7e22ce', '#581c87', '#2e1065'],
    accent: '#d8b4fe',
    pattern: 'mesh',
    finish: 'glossy',
    textTone: 'light',
    showChip: false,
  },

  // Cash & Savings
  {
    id: 'cash-emerald',
    label: 'كاش أخضر كلاسيكي',
    subtitle: 'CASH WALLET',
    bg: ['#15803d', '#14532d', '#052e16'],
    accent: '#4ade80',
    pattern: 'waves',
    finish: 'matte',
    textTone: 'light',
    showChip: false,
  },
  {
    id: 'cash-slate',
    label: 'محفظة جلد داكن',
    subtitle: 'CASH WALLET',
    bg: ['#292524', '#1c1917', '#0c0a09'],
    accent: '#f59e0b',
    pattern: 'carbon',
    finish: 'matte',
    textTone: 'light',
    showChip: false,
  },
  {
    id: 'savings-navy',
    label: 'ادخار كحلي وذهبي',
    subtitle: 'SAVINGS',
    bg: ['#1e3a8a', '#0f172a', '#020617'],
    accent: '#fbbf24',
    pattern: 'ribbon',
    finish: 'metallic',
    textTone: 'light',
    showChip: false,
  },
];

function universalBankDesigns(brandColor: string, showChip: boolean): CardDesign[] {
  return [
    {
      id: 'tier-brand',
      label: 'تصميم الجهة الرسمي',
      subtitle: 'SIGNATURE',
      bg: [brandColor, '#162032', '#0b1120'],
      accent: brandColor,
      pattern: 'waves',
      finish: 'glossy',
      textTone: 'light',
      showChip,
    },
    {
      id: 'tier-classic',
      label: 'كلاسيك (Classic)',
      subtitle: 'CLASSIC',
      bg: [brandColor, '#1e293b', '#0f172a'],
      accent: '#38bdf8',
      pattern: 'geometric',
      finish: 'matte',
      textTone: 'light',
      showChip,
    },
    {
      id: 'tier-gold',
      label: 'ذهبي (Gold)',
      subtitle: 'GOLD',
      bg: ['#b88a28', '#785312', '#2e1f06'],
      accent: '#fde047',
      pattern: 'ribbon',
      finish: 'metallic',
      textTone: 'light',
      showChip,
    },
    {
      id: 'tier-titanium',
      label: 'تيتانيوم (Titanium)',
      subtitle: 'TITANIUM',
      bg: ['#475569', '#273244', '#0f172a'],
      accent: '#cbd5e1',
      pattern: 'mesh',
      finish: 'metallic',
      textTone: 'light',
      showChip,
    },
    {
      id: 'tier-platinum',
      label: 'بلاتينيوم (Platinum)',
      subtitle: 'PLATINUM',
      bg: ['#cbd5e1', '#94a3b8', '#475569'],
      accent: brandColor,
      pattern: 'minimal',
      finish: 'metallic',
      textTone: 'dark',
      showChip,
    },
    {
      id: 'tier-black',
      label: 'بلاك / وورلد (Black Metal)',
      subtitle: 'WORLD BLACK',
      bg: ['#18181b', '#09090b', '#000000'],
      accent: '#f59e0b',
      pattern: 'carbon',
      finish: 'dark-metal',
      textTone: 'light',
      showChip,
    },
    {
      id: 'tier-meeza',
      label: 'كارت ميزة (Meeza)',
      subtitle: 'MEEZA',
      bg: ['#53328b', '#3b1f6b', '#1e1038'],
      accent: '#c084fc',
      pattern: 'rings',
      finish: 'glossy',
      textTone: 'light',
      showChip: true,
      defaultNetwork: 'meeza',
    },
  ];
}

export function cardDesignsFor(kind: WalletItem['kind'], institutionId?: string): CardDesign[] {
  const issuer = institutionId && !isCardNetworkId(institutionId) ? findInstitutionById(institutionId) : undefined;
  const brandColor = issuer?.color ?? walletDefaultColor(kind, institutionId);
  if (kind === 'cash') {
    return [
      ...SPECIFIC_CARD_DESIGNS.filter(d => d.id.startsWith('cash-')),
      ...universalBankDesigns(brandColor, false).slice(0, 3),
    ];
  }
  const specific = issuer ? SPECIFIC_CARD_DESIGNS.filter(d => d.issuerId === issuer.id) : [];
  const showChip = isCardWallet(kind) || kind === 'bank';
  const universal = universalBankDesigns(brandColor, showChip);
  if (kind === 'savings') {
    return [
      ...specific,
      ...SPECIFIC_CARD_DESIGNS.filter(d => d.id.startsWith('savings-')),
      ...universal,
    ];
  }
  return [...specific, ...universal];
}

export function resolveCardDesign(
  wallet: Pick<WalletItem, 'kind' | 'institutionId' | 'cardDesignId' | 'cardAccent' | 'color'>,
): CardDesign {
  const options = cardDesignsFor(wallet.kind, wallet.institutionId);
  const byId = wallet.cardDesignId
    ? options.find(item => item.id === wallet.cardDesignId) ?? SPECIFIC_CARD_DESIGNS.find(item => item.id === wallet.cardDesignId)
    : undefined;
  const base = byId ?? options[0];
  if (wallet.cardAccent && /^#[0-9a-f]{6}$/i.test(wallet.cardAccent)) {
    return { ...base, accent: wallet.cardAccent };
  }
  return base;
}

interface MatchRule {
  id: string;
  patterns: RegExp[];
  defaultDesignId?: string;
  defaultNetwork?: CardNetworkId;
}

const ISSUER_MATCH_RULES: MatchRule[] = [
  // Fintech & financing first (more specific than generic bank words)
  { id: 'telda', patterns: [/\btelda\b/i, /تيلدا/u], defaultDesignId: 'telda-black', defaultNetwork: 'mastercard' },
  { id: 'klivvr', patterns: [/\bklivvr\b/i, /كليفر/u], defaultDesignId: 'klivvr-black', defaultNetwork: 'visa' },
  { id: 'lucky', patterns: [/\blucky\b/i, /لاكي/u], defaultDesignId: 'lucky-pink', defaultNetwork: 'visa' },
  { id: 'nexta', patterns: [/\bnexta\b/i, /نكستا/u], defaultDesignId: 'nexta-dark', defaultNetwork: 'mastercard' },
  { id: 'valu', patterns: [/\bvalu\b/i, /فاليو/u], defaultDesignId: 'valu-teal', defaultNetwork: 'visa' },
  { id: 'fawry', patterns: [/\bfawry\b/i, /فوري/u, /yellow\s*card/i], defaultDesignId: 'fawry-yellow', defaultNetwork: 'meeza' },
  { id: 'egyptpost', patterns: [/egypt\s*post/i, /\byalla\b/i, /easypay/i, /البريد/u, /يلا/u], defaultDesignId: 'egyptpost-easypay', defaultNetwork: 'visa' },
  { id: 'instapay', patterns: [/instapay/i, /انستاباي|إنستاباي/u], defaultDesignId: 'instapay-purple' },
  { id: 'sympl', patterns: [/\bsympl\b/i, /سيمبل/u], defaultDesignId: 'sympl-indigo' },
  { id: 'souhoola', patterns: [/souhoola/i, /سهولة/u], defaultDesignId: 'souhoola-blue' },
  { id: 'contact', patterns: [/\bcontact\b/i, /كونتكت/u], defaultDesignId: 'contact-orange' },
  { id: 'aman', patterns: [/\baman\b/i, /امان|أمان/u], defaultDesignId: 'aman-green' },
  { id: 'forsa', patterns: [/\bforsa\b/i, /فرصة/u], defaultDesignId: 'forsa-amber' },
  { id: 'shahry', patterns: [/shahry/i, /شهري/u], defaultDesignId: 'shahry-blue' },
  { id: 'basata', patterns: [/basata/i, /بساطة/u] },
  { id: 'premium', patterns: [/premium\s*card/i, /بريميوم/u], defaultDesignId: 'premium-navy' },
  { id: 'halan', patterns: [/\bhalan\b/i, /حالا/u] },
  { id: 'moneyfellows', patterns: [/money\s*fellows/i, /ماني\s*فيلوز/u] },
  { id: 'thndr', patterns: [/thndr/i, /ثاندر/u] },
  { id: 'khazna', patterns: [/khazna/i, /خزنة/u] },

  // Mobile Wallets
  { id: 'vodafone', patterns: [/vodafone/i, /فودافون/u], defaultDesignId: 'vodafone-red' },
  { id: 'orange', patterns: [/\borange\b/i, /اورنج|أورنج|اورانج/u], defaultDesignId: 'orange-flame' },
  { id: 'etisalat', patterns: [/etisalat/i, /\be&\b/i, /اتصالات/u], defaultDesignId: 'etisalat-crimson' },
  { id: 'we', patterns: [/\bwe\s*pay\b/i, /وي\s*باي/u], defaultDesignId: 'we-violet' },

  // Egyptian Banks
  { id: 'nbe', patterns: [/\bnbe\b/i, /al\s*ahly/i, /الأهلي|الاهلي|الاهلى|الأهلى/u], defaultDesignId: 'nbe-classic' },
  { id: 'misr', patterns: [/\bbm\b/i, /banque\s*misr/i, /\bmisr\b/i, /بنك\s*مصر/u], defaultDesignId: 'misr-classic' },
  { id: 'cib', patterns: [/\bcib\b/i, /التجاري\s*الدولي/u], defaultDesignId: 'cib-prime' },
  { id: 'alex', patterns: [/\balex\b/i, /alexbank/i, /الإسكندرية|الاسكندرية/u], defaultDesignId: 'alex-inspire' },
  { id: 'qnb', patterns: [/\bqnb\b/i, /bebasata/i, /قطر\s*الوطني|ببساطة/u], defaultDesignId: 'qnb-classic' },
  { id: 'bdc', patterns: [/\bbdc\b/i, /banque\s*du\s*caire/i, /بنك\s*القاهرة/u] },
  { id: 'aaib', patterns: [/\baaib\b/i, /العربي\s*الأفريقي|العربي\s*الافريقي/u], defaultDesignId: 'aaib-emerald' },
  { id: 'hsbc', patterns: [/\bhsbc\b/i], defaultDesignId: 'hsbc-classic' },
  { id: 'mashreq', patterns: [/mashreq/i, /المشرق/u], defaultDesignId: 'mashreq-neo' },
  { id: 'egbank', patterns: [/eg\s*bank/i, /\bmint\b/i, /اي\s*جي\s*بنك|إي\s*جي\s*بنك/u], defaultDesignId: 'egbank-mint' },
  { id: 'fab', patterns: [/fabmisr/i, /\bfab\b/i, /أبوظبي\s*الأول|ابوظبي\s*الاول/u] },
  { id: 'adib', patterns: [/\badib\b/i, /مصرف\s*أبوظبي|مصرف\s*ابوظبي/u] },
  { id: 'adcb', patterns: [/\badcb\b/i, /أبوظبي\s*التجاري|ابوظبي\s*التجاري/u] },
  { id: 'ca', patterns: [/credit\s*agricole/i, /كريدي\s*أجريكول|كريدي\s*اجريكول/u] },
  { id: 'saib', patterns: [/\bsaib\b/i] },
  { id: 'faisal', patterns: [/faisal/i, /فيصل/u] },
  { id: 'albaraka', patterns: [/al\s*baraka|albaraka/i, /البركة/u] },
  { id: 'hdb', patterns: [/\bhdb\b/i, /التعمير\s*والإسكان|التعمير\s*والاسكان/u] },
  { id: 'nbk', patterns: [/\bnbk\b/i, /الكويت\s*الوطني/u] },
  { id: 'abk', patterns: [/\babk\b/i, /الأهلي\s*الكويتي/u] },
  { id: 'scb', patterns: [/\bscb\b/i, /قناة\s*السويس/u] },
  { id: 'ub', patterns: [/united\s*bank/i, /المصرف\s*المتحد/u] },
  { id: 'enbd', patterns: [/\benbd\b/i, /الإمارات\s*دبي|الامارات\s*دبي/u] },
  { id: 'arab', patterns: [/arab\s*bank/i, /البنك\s*العربي/u] },
  { id: 'attijari', patterns: [/attijari/i, /التجاري\s*وفا/u] },
  { id: 'nxt', patterns: [/bank\s*nxt/i, /\bnxt\b/i, /نكست/u] },
  { id: 'mid', patterns: [/midbank/i, /ميدبنك/u] },
];

function inferNetworkFromName(name: string): CardNetworkId | undefined {
  if (/meeza|ميزة|ميزه/iu.test(name)) return 'meeza';
  if (/master\s*card|mastercard|ماستر/iu.test(name)) return 'mastercard';
  if (/\bvisa\b|فيزا/iu.test(name)) return 'visa';
  return undefined;
}

function inferDesignVariant(wallet: WalletItem, issuerId?: string, ruleDefault?: string): string | undefined {
  const name = wallet.name;
  const color = (wallet.color ?? '').toLowerCase();
  if (issuerId === 'misr') {
    if (/gold|ذهب/iu.test(name) || color === '#6b5309' || color.startsWith('#8b6') || color.startsWith('#b88')) return 'misr-gold';
    if (/titanium|تيتانيوم/iu.test(name)) return 'misr-titanium';
    if (/world|وورلد/iu.test(name)) return 'misr-world';
    if (/\bgo\b|شباب/iu.test(name)) return 'misr-go';
    return 'misr-classic';
  }
  if (issuerId === 'nbe') {
    if (/meeza|ميزة/iu.test(name)) return 'nbe-meeza';
    if (/gold|ذهب/iu.test(name)) return 'nbe-gold';
    if (/platinum|بلاتين/iu.test(name)) return 'nbe-platinum';
    if (/world|وورلد/iu.test(name)) return 'nbe-world';
    return 'nbe-classic';
  }
  if (issuerId === 'cib') {
    if (/private/iu.test(name)) return 'cib-private';
    if (/wealth/iu.test(name)) return 'cib-wealth';
    if (/plus/iu.test(name)) return 'cib-plus';
    return 'cib-prime';
  }
  if (issuerId === 'qnb') {
    if (/bebasata|ببساطة/iu.test(name)) return 'qnb-bebasata';
    if (/first/iu.test(name)) return 'qnb-first';
    return 'qnb-classic';
  }
  if (issuerId === 'telda') {
    if (/plus|neon/iu.test(name)) return 'telda-neon';
    if (/purple|premium/iu.test(name)) return 'telda-purple';
    if (/white|classic|standard/iu.test(name)) return 'telda-classic';
    return 'telda-black';
  }
  if (issuerId === 'lucky') {
    if (/black|dark/iu.test(name) || color === '#0d0c0c') return 'lucky-dark';
    if (/orange|coral/iu.test(name)) return 'lucky-coral';
    return 'lucky-pink';
  }
  if (wallet.kind === 'cash') return 'cash-emerald';
  if (wallet.kind === 'savings' && !issuerId) return 'savings-navy';
  if (ruleDefault) return ruleDefault;
  if (issuerId) return cardDesignsFor(wallet.kind, issuerId)[0]?.id;
  return undefined;
}

export interface WalletUpgradeProposal {
  changed: boolean;
  patch: Partial<WalletItem>;
  matchedIssuerName?: string;
  matchedDesignLabel?: string;
  matchedNetwork?: CardNetworkId;
}

/**
 * Safely infers modern Egyptian bank/fintech issuer, card network, and card design
 * for existing wallets based on their name, legacy institutionId, kind, and color.
 * Never alters balance, openingBalance, currency, name, or id.
 */
export function inferWalletUpgrade(wallet: WalletItem): WalletUpgradeProposal {
  const currentIssuer = resolveWalletIssuer(wallet);
  const currentNetwork = resolveWalletNetwork(wallet);
  const matchedRule = ISSUER_MATCH_RULES.find(rule => rule.patterns.some(re => re.test(wallet.name)));

  const nextIssuerId = currentIssuer?.id ?? matchedRule?.id;
  const nextNetwork = currentNetwork ?? inferNetworkFromName(wallet.name) ?? matchedRule?.defaultNetwork;
  const nextDesignId = wallet.cardDesignId ?? inferDesignVariant(wallet, nextIssuerId, matchedRule?.defaultDesignId);

  const patch: Partial<WalletItem> = {};
  if (nextIssuerId && wallet.institutionId !== nextIssuerId) {
    patch.institutionId = nextIssuerId;
  }
  if (nextNetwork && wallet.cardNetwork !== nextNetwork) {
    patch.cardNetwork = nextNetwork;
  }
  if (nextDesignId && wallet.cardDesignId !== nextDesignId) {
    patch.cardDesignId = nextDesignId;
  }

  const changed = Object.keys(patch).length > 0;
  const resolvedIssuer = nextIssuerId ? findInstitutionById(nextIssuerId) : undefined;
  const resolvedDesign = nextDesignId
    ? resolveCardDesign({ ...wallet, ...patch })
    : undefined;

  return {
    changed,
    patch,
    matchedIssuerName: resolvedIssuer?.name,
    matchedDesignLabel: resolvedDesign?.label,
    matchedNetwork: nextNetwork,
  };
}
