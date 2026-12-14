/**
 * DriveQR Firestore Security Rules Verification Spec (Dirty Dozen TDD)
 * Run against Firebase Local Emulator Suite with @firebase/rules-unit-testing.
 */
import { readFileSync } from 'node:fs';

export interface SecurityTestCase {
  id: number;
  name: string;
  collection: 'merchants' | 'transactions' | 'payments';
  expected: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const RULES_SOURCE = readFileSync('firestore.rules', 'utf8');

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated transaction creation',
    collection: 'transactions',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'anon', status: 'GENERATED', amount: 100 },
  },
  {
    id: 2,
    name: 'Unverified email merchant creation',
    collection: 'merchants',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'u1', payeeName: 'Test', upiId: 'shop@okaxis', defaultNote: '', active: true },
  },
  {
    id: 3,
    name: 'Identity spoofing on ownerId',
    collection: 'transactions',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'victim-uid', txnRef: 'DQR-1700000000000-ABC123', amount: 250 },
  },
  {
    id: 4,
    name: 'Shadow ghost field injection',
    collection: 'merchants',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'u1', payeeName: 'Shop', upiId: 'shop@okhdfcbank', defaultNote: '', active: true, isAdmin: true },
  },
  {
    id: 5,
    name: 'Invalid UPI ID regex violation',
    collection: 'merchants',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'u1', payeeName: 'Shop', upiId: 'invalid-upi', defaultNote: '', active: true },
  },
  {
    id: 6,
    name: 'Amount bounds violation (> 100000 or <= 0)',
    collection: 'transactions',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'u1', amount: 250000, currency: 'INR', status: 'GENERATED' },
  },
  {
    id: 7,
    name: 'Forged client timestamp',
    collection: 'transactions',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'u1', createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 8,
    name: 'State shortcutting directly to PAID on create',
    collection: 'transactions',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'u1', status: 'PAID', amount: 50 },
  },
  {
    id: 9,
    name: 'Non-atomic transaction settlement without payment doc',
    collection: 'transactions',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'PAID', payerName: 'Riya', utrNumber: 'UTR123456' },
  },
  {
    id: 10,
    name: 'Terminal state tampering after PAID or EXPIRED',
    collection: 'transactions',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'GENERATED', amount: 1 },
  },
  {
    id: 11,
    name: 'Orphaned payment without matching GENERATED transaction',
    collection: 'payments',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'u1', txnRef: 'DQR-1700000000000-ORPHAN', amount: 500, utrNumber: 'UTR999999' },
  },
  {
    id: 12,
    name: 'Cross-owner list scraping attempt',
    collection: 'transactions',
    expected: 'PERMISSION_DENIED',
    payload: { queryOwnerId: 'other-user' },
  },
];
