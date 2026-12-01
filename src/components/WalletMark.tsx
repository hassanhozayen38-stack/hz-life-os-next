import { Banknote, CreditCard, Landmark, Smartphone, Wallet } from 'lucide-react';
import { isCardWallet, walletInstitution, walletLogo } from '../data/wallets';
import type { WalletItem } from '../types/lifeos';

export function WalletMark({ kind, institutionId }: Pick<WalletItem, 'kind' | 'institutionId'>) {
  const institution = walletInstitution(kind, institutionId);
  const logo = institution && walletLogo(institution.id);
  const Icon = kind === 'cash' ? Banknote : kind === 'bank' ? Landmark : kind === 'mobile' ? Smartphone
    : isCardWallet(kind) ? CreditCard : Wallet;

  return logo ? <span className="inline-flex h-10 w-16 shrink-0 items-center justify-center rounded-xl bg-white p-1.5">
    <img className="max-h-full max-w-full object-contain" src={logo} alt={institution.name} />
  </span> : <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
    <Icon className="size-5" aria-hidden="true" />
  </span>;
}
