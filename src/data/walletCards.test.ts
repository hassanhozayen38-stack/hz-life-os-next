import test from 'node:test';
import assert from 'node:assert/strict';
import {
  banks,
  cardNetworks,
  financeCompanies,
  mobileOperators,
  resolveWalletIssuer,
  resolveWalletNetwork,
  walletColor,
  walletInstitution,
  walletLogo,
} from './wallets';
import { cardDesignsFor, inferWalletUpgrade, resolveCardDesign } from './walletCards';
import { decodeRecord, encodeRecord } from '../vault/markdown';
import type { WalletItem } from '../types/lifeos';

test('all Egyptian banks, fintech companies, mobile operators, and networks have unique IDs and offline logos', () => {
  const all = [...banks, ...financeCompanies, ...mobileOperators, ...cardNetworks];
  assert.equal(new Set(all.map(item => item.id)).size, all.length);
  for (const item of all) {
    assert.ok(walletLogo(item.id)?.startsWith('data:image/'), `missing offline logo for ${item.id}`);
  }
});

test('card wallets support both Egyptian banks/fintech issuers AND Visa/Mastercard/Meeza networks', () => {
  assert.equal(walletInstitution('debit', 'telda')?.id, 'telda');
  assert.equal(walletInstitution('debit', 'cib')?.id, 'cib');
  assert.equal(walletInstitution('debit', 'meeza')?.id, 'meeza');
  assert.equal(walletInstitution('credit', 'valu')?.id, 'valu');
  assert.equal(walletInstitution('prepaid', 'fawry')?.id, 'fawry');

  // Legacy wallet compatibility (institutionId was set to network before 0.11.0)
  const legacyWallet = { kind: 'debit' as const, institutionId: 'mastercard' };
  assert.equal(resolveWalletNetwork(legacyWallet), 'mastercard');
  assert.equal(resolveWalletIssuer(legacyWallet), undefined);

  // Modern wallet with issuer + network independent
  const modernWallet = { kind: 'debit' as const, institutionId: 'telda', cardNetwork: 'mastercard' as const };
  assert.equal(resolveWalletNetwork(modernWallet), 'mastercard');
  assert.equal(resolveWalletIssuer(modernWallet)?.id, 'telda');
});

test('card designs resolve per bank/fintech and honor custom accent color override', () => {
  const nbeDesigns = cardDesignsFor('bank', 'nbe');
  assert.ok(nbeDesigns.some(d => d.id === 'nbe-classic'));
  assert.ok(nbeDesigns.some(d => d.id === 'nbe-gold'));

  const teldaDesigns = cardDesignsFor('debit', 'telda');
  assert.ok(teldaDesigns.some(d => d.id === 'telda-black'));

  const genericBankDesigns = cardDesignsFor('debit', 'hdb');
  assert.ok(genericBankDesigns.length >= 6);

  const custom = resolveCardDesign({
    kind: 'debit',
    institutionId: 'cib',
    cardDesignId: 'cib-prime',
    cardAccent: '#f43f5e',
    color: '#174497',
  });
  assert.equal(custom.id, 'cib-prime');
  assert.equal(custom.accent, '#f43f5e');
});

test('inferWalletUpgrade accurately matches Egyptian wallets without altering balances or names', () => {
  const cases: { input: WalletItem; issuer?: string; network?: string; design: string }[] = [
    {
      input: { id: 'w1', name: 'Telda', kind: 'debit', institutionId: 'mastercard', balance: 500, currency: 'ج.م', color: '#0d0c0c', iconName: 'Wallet', includeInTotal: true },
      issuer: 'telda',
      network: 'mastercard',
      design: 'telda-black',
    },
    {
      input: { id: 'w2', name: 'Lucky', kind: 'debit', institutionId: 'visa', balance: 200, currency: 'ج.م', color: '#da49d5', iconName: 'Wallet', includeInTotal: true },
      issuer: 'lucky',
      network: 'visa',
      design: 'lucky-pink',
    },
    {
      input: { id: 'w3', name: 'NBE Account', kind: 'bank', institutionId: 'nbe', balance: 1000, currency: 'ج.م', color: '#067448', iconName: 'Wallet', includeInTotal: true },
      issuer: 'nbe',
      design: 'nbe-classic',
    },
    {
      input: { id: 'w4', name: 'Alex Account', kind: 'bank', institutionId: 'alex', balance: 300, currency: 'ج.م', color: '#ec7725', iconName: 'Wallet', includeInTotal: true },
      issuer: 'alex',
      design: 'alex-inspire',
    },
    {
      input: { id: 'w5', name: 'BM', kind: 'bank', institutionId: 'misr', balance: 400, currency: 'ج.م', color: '#6b5309', iconName: 'Wallet', includeInTotal: true },
      issuer: 'misr',
      design: 'misr-gold',
    },
    {
      input: { id: 'w6', name: 'Vodafone Cash', kind: 'mobile', institutionId: 'vodafone', balance: 150, currency: 'ج.م', color: '#e60000', iconName: 'Wallet', includeInTotal: true },
      issuer: 'vodafone',
      design: 'vodafone-red',
    },
    {
      input: { id: 'w7', name: 'Cash', kind: 'cash', balance: 800, currency: 'ج.م', color: '#014b1c', iconName: 'Wallet', includeInTotal: true },
      design: 'cash-emerald',
    },
  ];

  for (const c of cases) {
    const res = inferWalletUpgrade(c.input);
    assert.equal(res.changed, true, `expected upgrade for ${c.input.name}`);
    const merged = { ...c.input, ...res.patch };
    assert.equal(merged.institutionId, c.issuer);
    assert.equal(merged.cardNetwork, c.network);
    assert.equal(merged.cardDesignId, c.design);
    assert.equal(merged.balance, c.input.balance);
    assert.equal(merged.name, c.input.name);
    // Idempotent once applied
    assert.equal(inferWalletUpgrade(merged).changed, false, `upgrade must be idempotent for ${c.input.name}`);
  }
});

test('Markdown encode/decode round-trips cardNetwork, cardDesignId, and cardAccent', () => {
  const wallet: WalletItem = {
    id: 'w-card-1',
    name: 'Telda Black',
    kind: 'debit',
    institutionId: 'telda',
    cardNetwork: 'mastercard',
    cardDesignId: 'telda-black',
    cardAccent: '#22c55e',
    balance: 1250,
    openingBalance: 1250,
    currency: 'ج.م',
    color: walletColor('#22c55e', 'debit', 'telda'),
    iconName: 'Wallet',
    includeInTotal: true,
  };
  const encoded = encodeRecord('wallets', wallet as unknown as Record<string, unknown> & { id: string });
  const decoded = decodeRecord(encoded);
  assert.equal(decoded.kind, 'wallets');
  assert.equal(decoded.record.institutionId, 'telda');
  assert.equal(decoded.record.cardNetwork, 'mastercard');
  assert.equal(decoded.record.cardDesignId, 'telda-black');
  assert.equal(decoded.record.cardAccent, '#22c55e');
});
