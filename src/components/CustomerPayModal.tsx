import React, { useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import {
  settleCustomerPaymentInDb,
  UTR_REGEX,
  type DriveQrTransaction,
} from '../lib/driveqrDb';

interface CustomerPayModalProps {
  transaction: DriveQrTransaction;
  onClose: () => void;
  onSettled: () => void;
}

function generateSampleUtr(): string {
  const digits = `${Date.now().toString().slice(-8)}${Math.floor(1000 + Math.random() * 9000)}`;
  return `UTR${digits}`;
}

export function CustomerPayModal({
  transaction,
  onClose,
  onSettled,
}: CustomerPayModalProps) {
  const [payerName, setPayerName] = useState('');
  const [payerUpiId, setPayerUpiId] = useState('');
  const [utrNumber, setUtrNumber] = useState(() => generateSampleUtr());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    const trimmedName = payerName.trim();
    const trimmedUtr = utrNumber.trim().toUpperCase();

    if (!trimmedName) {
      setError('Enter the customer name who paid.');
      return;
    }
    if (!UTR_REGEX.test(trimmedUtr)) {
      setError('UTR reference must be 6–36 alphanumeric characters.');
      return;
    }

    setSubmitting(true);
    try {
      await settleCustomerPaymentInDb({
        txn: transaction,
        payerName: trimmedName,
        payerUpiId: payerUpiId.trim(),
        utrNumber: trimmedUtr,
      });
      onSettled();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save customer payment.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settle-payment-title"
    >
      <div className="w-full max-w-[420px] bg-white border border-[#d5ddd7] rounded-2xl p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="settle-payment-title" className="text-lg font-bold tracking-tight text-[#14231c]">
              Confirm Customer Payment
            </h2>
            <p className="mt-0.5 text-xs text-[#5b6b63] font-mono tabular-nums">
              {transaction.txnRef} · ₹{transaction.amount.toFixed(2)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] -mr-2 -mt-2 flex items-center justify-center rounded-lg text-[#5b6b63] hover:text-[#14231c] hover:bg-[#f4f6f3] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="mt-5 space-y-4">
          <div>
            <label htmlFor="payer-name" className="block text-xs font-semibold text-[#14231c] mb-1.5">
              Customer Name
            </label>
            <input
              id="payer-name"
              type="text"
              value={payerName}
              onChange={(e) => setPayerName(e.target.value)}
              placeholder="e.g. Aarav Sharma"
              maxLength={80}
              required
              autoFocus
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#d5ddd7] bg-white text-sm text-[#14231c] placeholder:text-[#5b6b63]/60 focus:outline-none focus:border-[#0b6b4f]"
            />
          </div>

          <div>
            <label htmlFor="payer-upi" className="block text-xs font-semibold text-[#14231c] mb-1.5">
              Customer UPI ID <span className="font-normal text-[#5b6b63]">(optional)</span>
            </label>
            <input
              id="payer-upi"
              type="text"
              value={payerUpiId}
              onChange={(e) => setPayerUpiId(e.target.value)}
              placeholder="e.g. aarav@okicici"
              maxLength={120}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#d5ddd7] bg-white text-sm text-[#14231c] placeholder:text-[#5b6b63]/60 focus:outline-none focus:border-[#0b6b4f]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="utr-number" className="text-xs font-semibold text-[#14231c]">
                UPI / UTR Reference
              </label>
              <button
                type="button"
                onClick={() => setUtrNumber(generateSampleUtr())}
                className="text-xs font-semibold text-[#0b6b4f] hover:text-[#08553e] cursor-pointer"
              >
                New Ref
              </button>
            </div>
            <input
              id="utr-number"
              type="text"
              value={utrNumber}
              onChange={(e) => setUtrNumber(e.target.value)}
              placeholder="UTR123456789012"
              maxLength={36}
              required
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#d5ddd7] bg-white text-sm font-mono text-[#14231c] placeholder:text-[#5b6b63]/60 focus:outline-none focus:border-[#0b6b4f]"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-[#b42318]" role="alert">
              {error}
            </p>
          )}

          <div className="pt-1 flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="flex-1 min-h-[44px] rounded-xl border border-[#d5ddd7] bg-white hover:bg-[#f4f6f3] text-sm font-semibold text-[#14231c] transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 min-h-[44px] rounded-xl bg-[#0b6b4f] hover:bg-[#08553e] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? 'Saving...' : 'Save Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
