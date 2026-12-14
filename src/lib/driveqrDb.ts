import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export const UPI_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;
export const TXN_REF_REGEX = /^DQR-[0-9]{13}-[A-Z0-9]{6}$/;
export const UTR_REGEX = /^[a-zA-Z0-9\-_]{6,36}$/;

export type TransactionStatus = 'GENERATED' | 'PAID' | 'EXPIRED';

export interface MerchantProfile {
  id: string;
  ownerId: string;
  payeeName: string;
  upiId: string;
  defaultNote: string;
  active: boolean;
  createdAtMs: number;
}

export interface DriveQrTransaction {
  txnRef: string;
  ownerId: string;
  merchantId: string;
  upiId: string;
  payeeName: string;
  amount: number;
  currency: 'INR';
  note: string;
  upiUri: string;
  status: TransactionStatus;
  createdAtMs: number;
  updatedAtMs: number;
  payerName?: string;
  payerUpiId?: string;
  utrNumber?: string;
  paidAtMs?: number;
}

export interface CustomerPaymentRecord {
  txnRef: string;
  ownerId: string;
  upiId: string;
  payeeName: string;
  amount: number;
  currency: 'INR';
  payerName: string;
  payerUpiId: string;
  utrNumber: string;
  paidAtMs: number;
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) {
    return val.toMillis();
  }
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function isValidUpiId(upi: string): boolean {
  const trimmed = upi.trim();
  return trimmed.length >= 5 && trimmed.length <= 120 && UPI_REGEX.test(trimmed);
}

export function generateTxnRef(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `DQR-${Date.now()}-${suffix}`;
}

export function buildUpiUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  txnRef: string;
  note?: string;
}): string {
  const search = new URLSearchParams();
  search.set('pa', params.upiId.trim());
  search.set('pn', params.payeeName.trim().slice(0, 80));
  search.set('am', params.amount.toFixed(2));
  search.set('cu', 'INR');
  search.set('tr', params.txnRef);
  if (params.note && params.note.trim().length > 0) {
    search.set('tn', params.note.trim().slice(0, 100));
  }
  return `upi://pay?${search.toString()}`;
}

export function buildQrImageUrl(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  txnRef: string;
  note?: string;
  size?: number;
}): string {
  const search = new URLSearchParams();
  search.set('upiId', params.upiId.trim());
  search.set('payeeName', params.payeeName.trim().slice(0, 80));
  search.set('amount', params.amount.toFixed(2));
  search.set('txnRef', params.txnRef);
  if (params.note && params.note.trim().length > 0) {
    search.set('note', params.note.trim().slice(0, 100));
  }
  if (params.size) {
    search.set('size', String(params.size));
  }
  return `/api/qr/image?${search.toString()}`;
}

export function subscribeMerchants(
  ownerId: string,
  onData: (merchants: MerchantProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'merchants';
  const q = query(collection(db, path), where('ownerId', '==', ownerId), limit(50));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: MerchantProfile[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          ownerId: String(d.ownerId ?? ''),
          payeeName: String(d.payeeName ?? ''),
          upiId: String(d.upiId ?? ''),
          defaultNote: String(d.defaultNote ?? ''),
          active: Boolean(d.active),
          createdAtMs: timestampToMs(d.createdAt),
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        } else {
          throw wrapped;
        }
      }
    }
  );
}

export function subscribeTransactions(
  ownerId: string,
  onData: (transactions: DriveQrTransaction[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'transactions';
  const q = query(collection(db, path), where('ownerId', '==', ownerId), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: DriveQrTransaction[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          txnRef: String(d.txnRef ?? snap.id),
          ownerId: String(d.ownerId ?? ''),
          merchantId: String(d.merchantId ?? ''),
          upiId: String(d.upiId ?? ''),
          payeeName: String(d.payeeName ?? ''),
          amount: Number(d.amount ?? 0),
          currency: 'INR',
          note: String(d.note ?? ''),
          upiUri: String(d.upiUri ?? ''),
          status: (d.status as TransactionStatus) || 'GENERATED',
          createdAtMs: timestampToMs(d.createdAt),
          updatedAtMs: timestampToMs(d.updatedAt),
          payerName: typeof d.payerName === 'string' ? d.payerName : undefined,
          payerUpiId: typeof d.payerUpiId === 'string' ? d.payerUpiId : undefined,
          utrNumber: typeof d.utrNumber === 'string' ? d.utrNumber : undefined,
          paidAtMs: d.paidAt ? timestampToMs(d.paidAt) : undefined,
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        } else {
          throw wrapped;
        }
      }
    }
  );
}

export function subscribePayments(
  ownerId: string,
  onData: (payments: CustomerPaymentRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'payments';
  const q = query(collection(db, path), where('ownerId', '==', ownerId), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: CustomerPaymentRecord[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          txnRef: String(d.txnRef ?? snap.id),
          ownerId: String(d.ownerId ?? ''),
          upiId: String(d.upiId ?? ''),
          payeeName: String(d.payeeName ?? ''),
          amount: Number(d.amount ?? 0),
          currency: 'INR',
          payerName: String(d.payerName ?? ''),
          payerUpiId: String(d.payerUpiId ?? ''),
          utrNumber: String(d.utrNumber ?? ''),
          paidAtMs: timestampToMs(d.paidAt),
        };
      });
      items.sort((a, b) => b.paidAtMs - a.paidAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        } else {
          throw wrapped;
        }
      }
    }
  );
}

export async function createMerchantInDb(input: {
  payeeName: string;
  upiId: string;
  defaultNote?: string;
}): Promise<MerchantProfile> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Sign in to save your UPI ID.');
  }

  const payeeName = input.payeeName.trim().slice(0, 80);
  const upiId = input.upiId.trim().toLowerCase().slice(0, 120);
  const defaultNote = (input.defaultNote ?? '').trim().slice(0, 100);

  if (!payeeName) {
    throw new Error('Payee name is required.');
  }
  if (!isValidUpiId(upiId)) {
    throw new Error('Enter a valid UPI ID (e.g. name@okaxis).');
  }

  const rand = Math.random().toString(36).slice(2, 8);
  const merchantId = `m_${Date.now()}_${rand}`;
  const path = `merchants/${merchantId}`;

  try {
    await setDoc(doc(db, 'merchants', merchantId), {
      ownerId: uid,
      payeeName,
      upiId,
      defaultNote,
      active: true,
      createdAt: serverTimestamp(),
    });

    return {
      id: merchantId,
      ownerId: uid,
      payeeName,
      upiId,
      defaultNote,
      active: true,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMerchantInDb(merchantId: string): Promise<void> {
  const path = `merchants/${merchantId}`;
  try {
    await deleteDoc(doc(db, 'merchants', merchantId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createQrTransactionInDb(input: {
  merchantId?: string;
  upiId: string;
  payeeName: string;
  amount: number;
  note?: string;
}): Promise<DriveQrTransaction> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Sign in to generate and record a QR transaction.');
  }

  const upiId = input.upiId.trim().toLowerCase().slice(0, 120);
  const payeeName = input.payeeName.trim().slice(0, 80);
  const note = (input.note ?? '').trim().slice(0, 100);
  const merchantId = (input.merchantId ?? '').trim().slice(0, 128);
  const amount = Math.round(input.amount * 100) / 100;

  if (!isValidUpiId(upiId)) {
    throw new Error('Enter a valid UPI ID before generating a QR code.');
  }
  if (!payeeName) {
    throw new Error('Payee name is required.');
  }
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
    throw new Error('Amount must be greater than ₹0 and at most ₹1,00,000.');
  }

  const txnRef = generateTxnRef();
  const upiUri = buildUpiUri({ upiId, payeeName, amount, txnRef, note });
  const path = `transactions/${txnRef}`;

  try {
    await setDoc(doc(db, 'transactions', txnRef), {
      ownerId: uid,
      txnRef,
      merchantId,
      upiId,
      payeeName,
      amount,
      currency: 'INR',
      note,
      upiUri,
      status: 'GENERATED',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const now = Date.now();
    return {
      txnRef,
      ownerId: uid,
      merchantId,
      upiId,
      payeeName,
      amount,
      currency: 'INR',
      note,
      upiUri,
      status: 'GENERATED',
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function settleCustomerPaymentInDb(input: {
  txn: DriveQrTransaction;
  payerName: string;
  payerUpiId?: string;
  utrNumber: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Sign in to confirm customer payments.');
  }

  const payerName = input.payerName.trim().slice(0, 80);
  const payerUpiId = (input.payerUpiId ?? '').trim().toLowerCase().slice(0, 120);
  const utrNumber = input.utrNumber.trim().toUpperCase().slice(0, 36);

  if (!payerName) {
    throw new Error('Customer name is required.');
  }
  if (!UTR_REGEX.test(utrNumber)) {
    throw new Error('Enter a valid UTR / UPI reference (6–36 alphanumeric characters).');
  }

  const txnDocRef = doc(db, 'transactions', input.txn.txnRef);
  const paymentDocRef = doc(db, 'payments', input.txn.txnRef);
  const batch = writeBatch(db);
  const nowTs = serverTimestamp();

  batch.update(txnDocRef, {
    status: 'PAID',
    updatedAt: nowTs,
    payerName,
    payerUpiId,
    utrNumber,
    paidAt: nowTs,
  });

  batch.set(paymentDocRef, {
    ownerId: uid,
    txnRef: input.txn.txnRef,
    upiId: input.txn.upiId,
    payeeName: input.txn.payeeName,
    amount: input.txn.amount,
    currency: 'INR',
    payerName,
    payerUpiId,
    utrNumber,
    paidAt: nowTs,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `transactions/${input.txn.txnRef}`);
  }
}

export async function expireQrTransactionInDb(txnRef: string): Promise<void> {
  if (!TXN_REF_REGEX.test(txnRef)) {
    return;
  }
  const path = `transactions/${txnRef}`;
  try {
    await updateDoc(doc(db, 'transactions', txnRef), {
      status: 'EXPIRED',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
