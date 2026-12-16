import { Banknote, CreditCard, Landmark, Smartphone, Wallet } from 'lucide-react';
import type { WalletItem } from '../types/lifeos';
import { findInstitutionById, isCardWallet, resolveWalletIssuer, resolveWalletNetwork, walletLogo } from '../data/wallets';

export function WalletMark({ kind, institutionId, cardNetwork }: Pick<WalletItem, 'kind' | 'institutionId' | 'cardNetwork'>) {
  const issuer = resolveWalletIssuer({ kind, institutionId });
  const networkId = resolveWalletNetwork({ institutionId, cardNetwork });
  const target = issuer ?? findInstitutionById(networkId ?? institutionId);
  const logo = target ? walletLogo(target.id) : undefined;
  if (logo && target) {
    return (
      <span className="flex h-10 w-16 items-center justify-center rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-black/10">
        <img src={logo} alt={target.name} className="max-h-full max-w-full object-contain" />
      </span>
    );
  }
  const Icon = kind === 'cash' ? Banknote : kind === 'bank' ? Landmark : kind === 'mobile' ? Smartphone : isCardWallet(kind) ? CreditCard : Wallet;
  return <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/20"><Icon className="h-5 w-5" /></span>;
}
