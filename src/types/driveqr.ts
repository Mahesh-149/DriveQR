export type QrTransactionStatus = 'GENERATED' | 'PAID' | 'EXPIRED';

export interface MerchantProfile {
  id: string;
  ownerId: string;
  payeeName: string;
  upiId: string;
  defaultNote?: string;
  active: boolean;
  createdAt: string;
}

export interface CreateMerchantPayload {
  payeeName: string;
  upiId: string;
  defaultNote?: string;
  active?: boolean;
}

export interface QrGeneratePayload {
  upiId: string;
  payeeName: string;
  amount: number;
  note?: string;
  size?: number;
}

export interface QrTransaction {
  id: string;
  ownerId: string;
  txnRef: string;
  upiId: string;
  payeeName: string;
  amount: number;
  currency: 'INR';
  note: string;
  upiUri: string;
  status: QrTransactionStatus;
  payerName?: string;
  payerUpiId?: string;
  utrNumber?: string;
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  ownerId: string;
  txnRef: string;
  merchantUpiId: string;
  payeeName: string;
  amount: number;
  currency: 'INR';
  payerName: string;
  payerUpiId: string;
  utrNumber: string;
  paidAt: string;
}

export interface CustomerPayPayload {
  payerName: string;
  payerUpiId: string;
  utrNumber: string;
}

export interface TransactionSummary {
  totalGenerated: number;
  totalPaid: number;
  totalExpired: number;
  totalPending: number;
  totalAmountGenerated: number;
  totalAmountPaid: number;
  totalAmountPending: number;
}
