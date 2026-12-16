import type { ReactNode } from 'react';
import { Banknote, Landmark, Smartphone, Wallet } from 'lucide-react';
import type { CardNetworkId, WalletItem } from '../types/lifeos';
import {
  findCardNetwork,
  resolveWalletIssuer,
  resolveWalletNetwork,
  walletKinds,
  walletLogo,
} from '../data/wallets';
import { resolveCardDesign, type CardDesign, type CardPattern } from '../data/walletCards';

function CardPatternOverlay({ pattern, accent, dark }: { pattern: CardPattern; accent: string; dark: boolean }) {
  const stroke = dark ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.12)';
  if (pattern === 'waves') {
    return (
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 320 200" preserveAspectRatio="none" aria-hidden="true">
        <path d="M-20 145 C 60 90, 150 190, 340 110 L 340 220 L -20 220 Z" fill={accent} fillOpacity="0.18" />
        <path d="M-20 175 C 80 120, 190 205, 340 140" fill="none" stroke={stroke} strokeWidth="2" />
        <path d="M-20 125 C 90 70, 210 155, 340 90" fill="none" stroke={stroke} strokeWidth="1.2" />
      </svg>
    );
  }
  if (pattern === 'geometric') {
    return (
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 320 200" preserveAspectRatio="none" aria-hidden="true">
        <polygon points="210,0 320,0 320,145 145,200" fill={accent} fillOpacity="0.16" />
        <polygon points="260,0 320,0 320,95 210,200" fill="none" stroke={stroke} strokeWidth="1.5" />
        <line x1="0" y1="150" x2="170" y2="0" stroke={stroke} strokeWidth="1" />
      </svg>
    );
  }
  if (pattern === 'ribbon') {
    return (
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 320 200" preserveAspectRatio="none" aria-hidden="true">
        <path d="M-20 40 Q 160 150 340 20 L 340 70 Q 160 200 -20 90 Z" fill={accent} fillOpacity="0.2" />
        <path d="M-20 65 Q 160 175 340 45" fill="none" stroke={stroke} strokeWidth="1.5" />
      </svg>
    );
  }
  if (pattern === 'rings') {
    return (
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 320 200" preserveAspectRatio="none" aria-hidden="true">
        <circle cx="275" cy="40" r="88" fill={accent} fillOpacity="0.18" />
        <circle cx="275" cy="40" r="58" fill="none" stroke={stroke} strokeWidth="1.5" />
        <circle cx="35" cy="175" r="70" fill="none" stroke={stroke} strokeWidth="1.2" />
      </svg>
    );
  }
  if (pattern === 'carbon') {
    return (
      <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-35" viewBox="0 0 320 200" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <pattern id="hz-carbon-grid" width="12" height="12" patternUnits="userSpaceOnUse">
            <path d="M 12 0 L 0 0 0 12" fill="none" stroke={stroke} strokeWidth="0.9" />
          </pattern>
        </defs>
        <rect width="320" height="200" fill="url(#hz-carbon-grid)" />
        <rect x="0" y="186" width="320" height="14" fill={accent} fillOpacity="0.28" />
      </svg>
    );
  }
  if (pattern === 'mesh') {
    return (
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 320 200" preserveAspectRatio="none" aria-hidden="true">
        <circle cx="265" cy="155" r="95" fill={accent} fillOpacity="0.22" />
        <circle cx="55" cy="25" r="72" fill={accent} fillOpacity="0.12" />
      </svg>
    );
  }
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 320 200" preserveAspectRatio="none" aria-hidden="true">
      <rect x="0" y="0" width="320" height="4" fill={accent} fillOpacity="0.7" />
    </svg>
  );
}

function EmvChip({ dark }: { dark: boolean }) {
  return (
    <svg viewBox="0 0 42 30" className="h-6 w-8 shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id="hz-emv-gold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={dark ? '#94a3b8' : '#fde68a'} />
          <stop offset="50%" stopColor={dark ? '#64748b' : '#eab308'} />
          <stop offset="100%" stopColor={dark ? '#475569' : '#b45309'} />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="40" height="28" rx="5" fill="url(#hz-emv-gold)" stroke="rgba(0,0,0,0.28)" strokeWidth="1" />
      <path d="M14 1 V29 M28 1 V29 M1 10 H14 M28 10 H41 M1 20 H14 M28 20 H41" stroke="rgba(0,0,0,0.28)" strokeWidth="1" />
      <rect x="14" y="9" width="14" height="12" rx="2" fill="none" stroke="rgba(0,0,0,0.28)" strokeWidth="1" />
    </svg>
  );
}

function ContactlessIcon({ dark }: { dark: boolean }) {
  const stroke = dark ? 'rgba(15,23,42,0.55)' : 'rgba(255,255,255,0.65)';
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
      <path d="M8.5 15.5a5 5 0 0 0 0-7" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M11.8 18a8.5 8.5 0 0 0 0-12" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M15.2 20.5a12 12 0 0 0 0-17" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function NetworkBadge({ networkId }: { networkId?: CardNetworkId }) {
  if (!networkId) return null;
  const network = findCardNetwork(networkId);
  const logo = walletLogo(networkId);
  if (!network) return null;
  return (
    <span
      title={network.name}
      className="inline-flex h-7 min-w-[44px] items-center justify-center rounded-md bg-white/95 px-1.5 shadow-sm ring-1 ring-black/10"
    >
      {logo ? (
        <img src={logo} alt={network.name} className="h-4.5 max-w-[42px] object-contain" />
      ) : (
        <span className="text-[10px] font-extrabold tracking-wider text-slate-900">{network.name}</span>
      )}
    </span>
  );
}

function cardBackground(design: CardDesign): string {
  const [c1, c2, c3] = design.bg;
  return `radial-gradient(circle at 88% 12%, color-mix(in srgb, ${design.accent} 42%, transparent), transparent 55%), linear-gradient(135deg, ${c1} 0%, ${c2} 56%, ${c3} 100%)`;
}

export interface WalletCardVisualProps {
  wallet: Pick<WalletItem, 'name' | 'kind' | 'institutionId' | 'cardNetwork' | 'cardDesignId' | 'cardAccent' | 'color' | 'currency'>;
  balanceLabel?: string;
  topAction?: ReactNode;
  bottomAction?: ReactNode;
  compact?: boolean;
}

export function WalletCardVisual({
  wallet,
  balanceLabel,
  topAction,
  bottomAction,
  compact = false,
}: WalletCardVisualProps) {
  const design = resolveCardDesign(wallet);
  const issuer = resolveWalletIssuer(wallet);
  const network = resolveWalletNetwork(wallet);
  const issuerLogo = issuer ? walletLogo(issuer.id) : undefined;
  const isDarkText = design.textTone === 'dark';
  const textPrimary = isDarkText ? 'text-slate-950' : 'text-white';
  const textMuted = isDarkText ? 'text-slate-800/80' : 'text-white/80';
  const KindIcon = wallet.kind === 'cash' ? Banknote : wallet.kind === 'mobile' ? Smartphone : wallet.kind === 'bank' ? Landmark : Wallet;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl shadow-lg ring-1 ring-white/15 flex flex-col justify-between ${
        compact ? 'p-3.5 min-h-[148px] gap-2.5' : 'p-4 min-h-[184px] gap-3.5'
      } ${textPrimary}`}
      style={{ background: cardBackground(design) }}
    >
      <CardPatternOverlay pattern={design.pattern} accent={design.accent} dark={isDarkText} />

      {/* Glossy top sheen */}
      {design.finish === 'glossy' && (
        <div
          className="pointer-events-none absolute -top-12 -left-10 h-32 w-48 rotate-12 rounded-full bg-white/15 blur-xl"
          aria-hidden="true"
        />
      )}

      {/* Top Row: Issuer Logo + Tier + Top Action */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {issuerLogo ? (
            <span className="flex h-9 w-14 shrink-0 items-center justify-center rounded-lg bg-white/95 p-1 shadow-sm ring-1 ring-black/10">
              <img src={issuerLogo} alt={issuer?.name ?? ''} className="max-h-full max-w-full object-contain" />
            </span>
          ) : (
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${isDarkText ? 'bg-slate-900/10' : 'bg-white/15'}`}>
              <KindIcon className="h-4.5 w-4.5" />
            </span>
          )}
          <div className="min-w-0">
            <div className="truncate text-[11px] font-bold leading-tight">
              {issuer?.name ?? walletKinds[wallet.kind]}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span
                className="inline-block h-1.5 w-1.5 rounded-full shrink-0"
                style={{ backgroundColor: design.accent }}
              />
              <span className={`truncate text-[10px] font-semibold tracking-wider uppercase ${textMuted}`}>
                {design.subtitle}
              </span>
            </div>
          </div>
        </div>
        {topAction && <div className="relative z-20 shrink-0">{topAction}</div>}
      </div>

      {/* Middle Row: EMV Chip + Contactless */}
      {design.showChip && (
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <EmvChip dark={isDarkText} />
            <ContactlessIcon dark={isDarkText} />
          </div>
          <span className={`text-[10px] font-medium ${textMuted}`}>{walletKinds[wallet.kind]}</span>
        </div>
      )}

      {/* Bottom Row: Wallet Name + Balance + Network Badge */}
      <div className="relative z-10 flex items-end justify-between gap-2 pt-1">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-bold">{wallet.name || 'اسم المحفظة'}</span>
            {bottomAction}
          </div>
          {balanceLabel !== undefined && (
            <div className={`font-mono-num font-extrabold leading-tight mt-0.5 ${compact ? 'text-lg' : 'text-xl'}`}>
              {balanceLabel}
            </div>
          )}
        </div>
        <NetworkBadge networkId={network} />
      </div>
    </div>
  );
}

export function WalletCardMini({
  design,
  selected,
  onClick,
  accentOverride,
}: {
  design: CardDesign;
  selected: boolean;
  onClick: () => void;
  accentOverride?: string;
}) {
  const effective: CardDesign = accentOverride && /^#[0-9a-f]{6}$/i.test(accentOverride)
    ? { ...design, accent: accentOverride }
    : design;
  const isDarkText = effective.textTone === 'dark';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`group relative overflow-hidden rounded-xl p-2.5 text-right transition-all ${
        selected
          ? 'ring-2 ring-sky-500 ring-offset-2 ring-offset-white dark:ring-offset-slate-900 scale-[1.01]'
          : 'ring-1 ring-slate-200 dark:ring-slate-700 hover:ring-sky-400'
      }`}
      style={{ background: cardBackground(effective) }}
    >
      <CardPatternOverlay pattern={effective.pattern} accent={effective.accent} dark={isDarkText} />
      <div className={`relative z-10 flex flex-col justify-between min-h-[58px] ${isDarkText ? 'text-slate-950' : 'text-white'}`}>
        <div className="flex items-center justify-between gap-1">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: effective.accent }} />
          <span className="text-[9px] font-bold tracking-wider uppercase opacity-80">{effective.subtitle}</span>
        </div>
        <div className="text-[11px] font-bold leading-snug line-clamp-2 mt-1">{effective.label}</div>
      </div>
    </button>
  );
}
