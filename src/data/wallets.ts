import type { CardNetworkId, WalletItem } from '../types/lifeos';
import walletLogos from './walletLogos.json';

export const walletKinds = {
  bank: 'حساب بنكي',
  credit: 'بطاقة ائتمان (Credit)',
  debit: 'بطاقة خصم مباشر (Debit)',
  prepaid: 'بطاقة مسبقة الدفع',
  mobile: 'محفظة كاش للمحمول',
  cash: 'كاش نقدي',
  card: 'بطاقة',
  savings: 'ادخار',
} satisfies Record<WalletItem['kind'], string>;

export type InstitutionCategory = 'bank' | 'fintech' | 'mobile' | 'network';

export interface Institution {
  id: string;
  name: string;
  domain: string;
  color: string;
  category: InstitutionCategory;
}

const institutions = (
  category: InstitutionCategory,
  rows: [string, string, string, string][],
): Institution[] =>
  rows.map(([id, name, domain, color]) => ({ id, name, domain, color, category }));

export const banks = institutions('bank', [
  ['nbe', 'البنك الأهلي المصري', 'nbe.com.eg', '#067448'],
  ['misr', 'بنك مصر', 'banquemisr.com', '#a71930'],
  ['cib', 'البنك التجاري الدولي (CIB)', 'cibeg.com', '#174497'],
  ['bdc', 'بنك القاهرة', 'bdc.com.eg', '#a68242'],
  ['alex', 'بنك الإسكندرية', 'alexbank.com', '#ec7725'],
  ['qnb', 'بنك قطر الوطني مصر (QNB)', 'qnb.com.eg', '#7c153b'],
  ['aaib', 'البنك العربي الأفريقي الدولي', 'aaib.com', '#005c54'],
  ['arab', 'البنك العربي', 'arabbank.com', '#126b8f'],
  ['aib', 'المصرف العربي الدولي', 'aib.com.eg', '#28456d'],
  ['abc', 'بنك ABC مصر', 'bank-abc.com', '#972464'],
  ['egbank', 'إي جي بنك (البنك المصري الخليجي)', 'eg-bank.com', '#008780'],
  ['saib', 'بنك الشركة المصرفية العربية الدولية (saib)', 'saib.com.eg', '#194f81'],
  ['ebank', 'البنك المصري لتنمية الصادرات (EBank)', 'ebank.com.eg', '#17447e'],
  ['faisal', 'بنك فيصل الإسلامي المصري', 'faisalbank.com.eg', '#296850'],
  ['albaraka', 'بنك البركة مصر', 'albaraka.com.eg', '#b4193e'],
  ['attijari', 'التجاري وفا بنك إيجيبت', 'attijariwafabank.com.eg', '#ea7117'],
  ['adib', 'مصرف أبوظبي الإسلامي مصر', 'adib.eg', '#147fa7'],
  ['abk', 'البنك الأهلي الكويتي مصر', 'abkegypt.com', '#174c97'],
  ['hdb', 'بنك التعمير والإسكان', 'hdb-egy.com', '#4b8e3f'],
  ['nbk', 'بنك الكويت الوطني مصر', 'nbk.com', '#1d4391'],
  ['ealbank', 'البنك العقاري المصري العربي', 'ealbank.com', '#217143'],
  ['scb', 'بنك قناة السويس', 'scbank.com.eg', '#00519d'],
  ['ahli', 'بيت التمويل الكويتي مصر (الأهلي المتحد سابقًا)', 'eg.kfh.com', '#008657'],
  ['ub', 'المصرف المتحد', 'theubeg.com', '#107144'],
  ['hsbc', 'بنك HSBC مصر', 'hsbc.com.eg', '#db0011'],
  ['adcb', 'بنك أبوظبي التجاري مصر', 'adcb.com.eg', '#b9212e'],
  ['fab', 'بنك أبوظبي الأول مصر (FABMISR)', 'fabmisr.com.eg', '#096794'],
  ['citi', 'سيتي بنك مصر', 'citigroup.com', '#056dae'],
  ['ca', 'كريدي أجريكول مصر', 'ca-egypt.com', '#007b71'],
  ['mashreq', 'بنك المشرق مصر', 'mashreq.com', '#f0622e'],
  ['enbd', 'بنك الإمارات دبي الوطني مصر', 'emiratesnbd.com.eg', '#15467d'],
  ['nxt', 'بنك نكست (Bank NXT)', 'banknxt.com', '#432b76'],
  ['mid', 'ميدبنك (MIDBANK)', 'midbank.com.eg', '#1f3c8e'],
  ['idb', 'بنك التنمية الصناعية', 'idb.com.eg', '#16447d'],
  ['abe', 'البنك الزراعي المصري', 'abe.com.eg', '#297c49'],
  ['standard', 'ستاندرد تشارترد مصر', 'sc.com', '#128568'],
]);

export const financeCompanies = institutions('fintech', [
  ['telda', 'تيلدا (Telda)', 'telda.app', '#111827'],
  ['klivvr', 'كليفر (Klivvr)', 'klivvr.com', '#0f172a'],
  ['lucky', 'لاكي (Lucky)', 'lucky.app', '#d946ef'],
  ['nexta', 'نكستا (Nexta)', 'nexta.eg', '#0f766e'],
  ['valu', 'فاليو (valU)', 'valu.com.eg', '#0d9488'],
  ['fawry', 'فوري (Fawry Yellow Card)', 'fawry.com', '#eab308'],
  ['egyptpost', 'البريد المصري (Yalla / EasyPay)', 'egyptpost.org', '#006847'],
  ['instapay', 'إنستاباي (InstaPay)', 'instapay.eg', '#6d28d9'],
  ['sympl', 'سيمبل (Sympl)', 'sympl.ai', '#4f46e5'],
  ['souhoola', 'سهولة (Souhoola)', 'souhoola.com', '#0284c7'],
  ['contact', 'كونتكت (Contact)', 'contact.eg', '#ea580c'],
  ['aman', 'أمان (Aman)', 'amanstores.com', '#15803d'],
  ['forsa', 'فرصة (Forsa)', 'forsaegypt.com', '#f97316'],
  ['shahry', 'شهري (Shahry)', 'shahry.app', '#2563eb'],
  ['basata', 'بساطة (Basata)', 'basata.com', '#16a34a'],
  ['premium', 'بريميوم كارد (Premium Card)', 'premiumcard.net', '#1e3a8a'],
  ['halan', 'حالا (Halan)', 'halan.com', '#0284c7'],
  ['moneyfellows', 'ماني فيلوز (MoneyFellows)', 'moneyfellows.com', '#059669'],
  ['thndr', 'ثاندر (Thndr)', 'thndr.app', '#10b981'],
  ['khazna', 'خزنة (Khazna)', 'khazna.app', '#7c3aed'],
]);

export const mobileOperators = institutions('mobile', [
  ['vodafone', 'Vodafone Cash', 'vodafone.com.eg', '#e60000'],
  ['orange', 'Orange Cash', 'orange.eg', '#f27600'],
  ['etisalat', 'e& Cash', 'eand.eg', '#ca163b'],
  ['we', 'WE Pay', 'te.eg', '#7115a0'],
]);

export const cardNetworks = institutions('network', [
  ['visa', 'Visa', 'visa.com', '#1a1f71'],
  ['meeza', 'Meeza · ميزة', 'meeza-eg.com', '#53328b'],
  ['mastercard', 'Mastercard', 'mastercard.com', '#dc342b'],
]);

export const allInstitutions: Institution[] = [
  ...banks,
  ...financeCompanies,
  ...mobileOperators,
  ...cardNetworks,
];

const CARD_NETWORK_IDS = new Set<string>(['visa', 'mastercard', 'meeza']);

export const isCardNetworkId = (id?: string): id is CardNetworkId =>
  typeof id === 'string' && CARD_NETWORK_IDS.has(id);

export const isCardWallet = (kind: WalletItem['kind']) =>
  kind === 'credit' || kind === 'debit' || kind === 'prepaid' || kind === 'card';

export const supportsCardNetwork = (kind: WalletItem['kind']) =>
  isCardWallet(kind) || kind === 'bank';

export function walletIssuers(kind: WalletItem['kind']): Institution[] {
  if (kind === 'bank') return [...banks, ...financeCompanies];
  if (kind === 'mobile') return [...mobileOperators, ...financeCompanies];
  if (isCardWallet(kind) || kind === 'savings') return [...banks, ...financeCompanies, ...mobileOperators];
  return [];
}

export function walletInstitutions(kind: WalletItem['kind']) {
  if (kind === 'bank') return [...banks, ...financeCompanies];
  if (kind === 'mobile') return [...mobileOperators, ...financeCompanies];
  if (isCardWallet(kind)) return [...banks, ...financeCompanies, ...cardNetworks];
  if (kind === 'savings') return [...banks, ...financeCompanies];
  return [];
}

export function findInstitutionById(id?: string): Institution | undefined {
  if (!id) return undefined;
  return allInstitutions.find(item => item.id === id);
}

export function findCardNetwork(id?: string): Institution | undefined {
  if (!id) return undefined;
  return cardNetworks.find(item => item.id === id);
}

export function walletInstitution(kind: WalletItem['kind'], id?: string) {
  return walletInstitutions(kind).find(item => item.id === id);
}

export function resolveWalletNetwork(wallet: Pick<WalletItem, 'institutionId' | 'cardNetwork'>): CardNetworkId | undefined {
  if (isCardNetworkId(wallet.cardNetwork)) return wallet.cardNetwork;
  if (isCardNetworkId(wallet.institutionId)) return wallet.institutionId;
  return undefined;
}

export function resolveWalletIssuer(wallet: Pick<WalletItem, 'kind' | 'institutionId'>): Institution | undefined {
  if (!wallet.institutionId || isCardNetworkId(wallet.institutionId)) return undefined;
  return walletIssuers(wallet.kind).find(item => item.id === wallet.institutionId) ?? findInstitutionById(wallet.institutionId);
}

export function walletDefaultColor(kind: WalletItem['kind'], institutionId?: string) {
  return walletInstitution(kind, institutionId)?.color ?? (kind === 'cash' ? '#15803d' : '#315978');
}

export function walletColor(color: string | undefined, kind: WalletItem['kind'], institutionId?: string) {
  return color && /^#[0-9a-f]{6}$/i.test(color) ? color : walletDefaultColor(kind, institutionId);
}

export function walletLogo(id: string) {
  return (walletLogos as Record<string, string>)[id];
}
