export type QrTransactionStatus = 'GENERATED' | 'MARKED_PAID' | 'EXPIRED';

export interface MerchantProfile {
  id: number;
  payeeName: string;
  upiId: string;
  defaultNote: string | null;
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
  merchantId?: number;
  upiId?: string;
  payeeName?: string;
  amount: number;
  note?: string;
  size?: number;
}

export interface QrGenerateResponse {
  txnRef: string;
  upiId: string;
  payeeName: string;
  amount: number;
  formattedAmount: string;
  currency: string;
  note: string;
  upiUri: string;
  size: number;
  qrImageBase64: string;
  createdAt: string;
}

export interface QrTransaction {
  id: number;
  txnRef: string;
  upiId: string;
  payeeName: string;
  amount: number;
  currency: string;
  note: string | null;
  upiUri: string;
  status: QrTransactionStatus;
  createdAt: string;
}

export interface TransactionPage {
  content: QrTransaction[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface TransactionSummary {
  totalGenerated: number;
  totalMarkedPaid: number;
  totalExpired: number;
  totalPending: number;
  totalAmountGenerated: number;
  totalAmountPaid: number;
  totalAmountPending: number;
}

export interface TransactionFilters {
  upiId?: string;
  minAmount?: string;
  maxAmount?: string;
  status?: QrTransactionStatus | '';
  fromDate?: string;
  toDate?: string;
  page?: number;
  size?: number;
}
