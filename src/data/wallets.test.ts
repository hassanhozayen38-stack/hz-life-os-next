import assert from 'node:assert/strict';
import test from 'node:test';
import { banks, cardNetworks, mobileOperators, walletColor, walletInstitution, walletLogo } from './wallets';
import { decodeRecord, encodeRecord } from '../vault/markdown';

test('each listed institution has a unique identifier and an offline logo', () => {
  const institutions = [...banks, ...mobileOperators, ...cardNetworks];
  assert.equal(new Set(institutions.map(item => item.id)).size, institutions.length);
  for (const { id } of institutions) assert.match(walletLogo(id), /^data:image\//);
  for (const kind of ['credit', 'debit', 'prepaid'] as const) assert.equal(walletInstitution(kind, 'meeza')?.id, 'meeza');
  assert.equal(walletInstitution('bank', 'vodafone'), undefined);
  assert.equal(walletColor(undefined, 'cash'), '#15803d');
  assert.equal(walletColor('#aabbcc', 'bank', 'alex'), '#aabbcc');
});

test('wallet identity, currency, and balances survive saving their new classification', () => {
  const prior = { id: 'wallet-1', name: 'محفظة', currency: 'ج.م', balance: 145.5, openingBalance: 100, includeInTotal: false };
  const updated = { ...prior, kind: 'bank', institutionId: 'nbe', color: walletColor(undefined, 'bank', 'nbe') };
  assert.deepEqual(decodeRecord(encodeRecord('wallets', updated)).record, updated);
});
