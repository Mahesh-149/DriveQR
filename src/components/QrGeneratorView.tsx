import {useEffect, useState, type FormEvent} from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  QrCode,
  RefreshCw,
  Smartphone,
  UserPlus,
  XCircle,
} from 'lucide-react';
import {driveQrApi, formatInr, formatTimestamp, isValidUpiId} from '../lib/api';
import type {
  CreateMerchantPayload,
  MerchantProfile,
  QrGeneratePayload,
  QrTransaction,
  QrTransactionStatus,
  TransactionSummary,
} from '../types/driveqr';

const QR_SIZES = [300, 400, 512];

interface QrGeneratorViewProps {
  merchants: MerchantProfile[];
  transactions: QrTransaction[];
  summary: TransactionSummary;
  selectedProfileForForm: MerchantProfile | null;
  activeTxnRef: string | null;
  activeQrSize: number;
  loadingData: boolean;
  onGenerateQr: (payload: QrGeneratePayload, saveProfilePayload?: CreateMerchantPayload) => Promise<void>;
  onOpenCustomerPay: (txn: QrTransaction) => void;
  onExpireTransaction: (txnRef: string) => Promise<void>;
  onRedisplayTransaction: (txn: QrTransaction) => void;
  onViewAllTransactions: () => void;
  focusTrigger: number;
}

export function QrGeneratorView({
  merchants,
  transactions,
  summary,
  selectedProfileForForm,
  activeTxnRef,
  activeQrSize,
  loadingData,
  onGenerateQr,
  onOpenCustomerPay,
  onExpireTransaction,
  onRedisplayTransaction,
  onViewAllTransactions,
  focusTrigger,
}: QrGeneratorViewProps) {
  const [selectedMerchantId, setSelectedMerchantId] = useState<string>('');
  const [upiId, setUpiId] = useState<string>('');
  const [payeeName, setPayeeName] = useState<string>('');
  const [amountInput, setAmountInput] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [qrSize, setQrSize] = useState<number>(300);
  const [saveProfile, setSaveProfile] = useState<boolean>(false);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [copiedUri, setCopiedUri] = useState<boolean>(false);
  const [expiringTxnRef, setExpiringTxnRef] = useState<string | null>(null);

  const activeTransaction =
    (activeTxnRef ? transactions.find((t) => t.txnRef === activeTxnRef) : null) ??
    transactions[0] ??
    null;

  useEffect(() => {
    if (selectedProfileForForm) {
      setSelectedMerchantId(selectedProfileForForm.id);
      setUpiId(selectedProfileForForm.upiId);
      setPayeeName(selectedProfileForForm.payeeName);
      setNote(selectedProfileForForm.defaultNote ?? '');
      setSaveProfile(false);
      setErrorMessage(null);
      setFieldErrors({});
    }
  }, [selectedProfileForForm]);

  useEffect(() => {
    if (focusTrigger > 0) {
      const input = document.getElementById('driveqr-upi-input');
      input?.focus();
    }
  }, [focusTrigger]);

  const handleMerchantSelect = (value: string) => {
    setSelectedMerchantId(value);
    setFieldErrors({});
    setErrorMessage(null);
    if (!value) return;
    const found = merchants.find((m) => m.id === value);
    if (found) {
      setUpiId(found.upiId);
      setPayeeName(found.payeeName);
      if (found.defaultNote) {
        setNote(found.defaultNote);
      }
      setSaveProfile(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    const trimmedUpi = upiId.trim().toLowerCase();
    const trimmedPayee = payeeName.trim();
    const parsedAmount = Number(amountInput);

    const localErrors: Record<string, string> = {};
    if (!isValidUpiId(trimmedUpi)) {
      localErrors.upiId = 'Enter a valid UPI ID such as store@okicici or merchant@upi.';
    }
    if (trimmedPayee.length < 2) {
      localErrors.payeeName = 'Payee name must be at least 2 characters.';
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 100000) {
      localErrors.amount = 'Enter an amount between ₹0.01 and ₹1,00,000.00.';
    }

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    setSubmitting(true);
    try {
      const shouldSaveProfile =
        saveProfile && !merchants.some((m) => m.upiId.toLowerCase() === trimmedUpi);

      await onGenerateQr(
        {
          upiId: trimmedUpi,
          payeeName: trimmedPayee,
          amount: Math.round(parsedAmount * 100) / 100,
          note: note.trim() || undefined,
          size: qrSize,
        },
        shouldSaveProfile
          ? {
              payeeName: trimmedPayee,
              upiId: trimmedUpi,
              defaultNote: note.trim() || undefined,
            }
          : undefined
      );
      setSaveProfile(false);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not generate the UPI QR code.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeQrImageUrl = activeTransaction
    ? driveQrApi.buildQrImageUrl({
        upiId: activeTransaction.upiId,
        payeeName: activeTransaction.payeeName,
        amount: activeTransaction.amount,
        note: activeTransaction.note,
        txnRef: activeTransaction.txnRef,
        size: activeQrSize,
      })
    : '';

  const handleCopyUri = async () => {
    if (!activeTransaction) return;
    try {
      await navigator.clipboard.writeText(activeTransaction.upiUri);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      setErrorMessage('Clipboard copy was blocked by the browser.');
    }
  };

  const handleDownloadPng = () => {
    if (!activeTransaction) return;
    const downloadUrl = driveQrApi.buildQrImageUrl({
      upiId: activeTransaction.upiId,
      payeeName: activeTransaction.payeeName,
      amount: activeTransaction.amount,
      note: activeTransaction.note,
      txnRef: activeTransaction.txnRef,
      size: activeQrSize,
      download: true,
    });
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = `${activeTransaction.txnRef}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleExpire = async (txnRef: string) => {
    setExpiringTxnRef(txnRef);
    try {
      await onExpireTransaction(txnRef);
    } finally {
      setExpiringTxnRef(null);
    }
  };

  const collectionRate =
    summary.totalGenerated > 0
      ? `${Math.round((summary.totalPaid / summary.totalGenerated) * 100)}%`
      : '0%';

  const upiLiveValid = upiId.trim().length > 0 && isValidUpiId(upiId);
  const upiLiveInvalid = upiId.trim().length > 0 && !isValidUpiId(upiId);

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Unique QRs Stored</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {loadingData ? '—' : summary.totalGenerated}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {loadingData ? 'Syncing database' : `${summary.totalPending} awaiting payment`}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Amount Requested</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {loadingData ? '—' : formatInr(summary.totalAmountGenerated)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Unique NPCI UPI transactions</p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Customer Payments Stored</p>
          <p className="mt-1.5 text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
            {loadingData ? '—' : formatInr(summary.totalAmountPaid)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {loadingData ? '—' : `${summary.totalPaid} settled receipts`}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Settlement Rate</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {loadingData ? '—' : collectionRate}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {loadingData ? '—' : `${merchants.length} saved UPI profiles`}
          </p>
        </div>
      </section>

      {/* Primary Two-Column Generator & Live QR Card */}
      <section className="grid grid-cols-1 lg:grid-cols-12 items-stretch gap-6">
        {/* Left: Payment Input Form */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Generate Unique Payment QR</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Creates a unique transaction ID in the database and generates a scannable UPI QR locked to the exact amount.
                </p>
              </div>
              {merchants.length > 0 && (
                <div className="shrink-0">
                  <label htmlFor="saved-merchant-select" className="sr-only">
                    Select saved merchant profile
                  </label>
                  <select
                    id="saved-merchant-select"
                    value={selectedMerchantId}
                    onChange={(e) => handleMerchantSelect(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  >
                    <option value="">Saved Profiles ({merchants.length})</option>
                    {merchants.map((merchant) => (
                      <option key={merchant.id} value={merchant.id}>
                        {merchant.payeeName} ({merchant.upiId})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-5" noValidate>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="driveqr-upi-input" className="block text-xs font-medium text-slate-700">
                    UPI ID (VPA)
                  </label>
                  <input
                    id="driveqr-upi-input"
                    type="text"
                    value={upiId}
                    onChange={(e) => {
                      setUpiId(e.target.value);
                      setSelectedMerchantId('');
                      setFieldErrors((prev) => {
                        const next = {...prev};
                        delete next.upiId;
                        return next;
                      });
                    }}
                    placeholder="merchant@okicici"
                    autoComplete="off"
                    className={`mt-1.5 block w-full rounded-lg border px-3.5 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
                      fieldErrors.upiId || upiLiveInvalid
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-500/20'
                        : upiLiveValid
                          ? 'border-emerald-300 focus:border-teal-600 focus:ring-teal-600/20'
                          : 'border-slate-200 focus:border-teal-600 focus:ring-teal-600/20'
                    }`}
                  />
                  {fieldErrors.upiId ? (
                    <p className="mt-1.5 text-xs text-red-600">{fieldErrors.upiId}</p>
                  ) : upiLiveInvalid ? (
                    <p className="mt-1.5 text-xs text-amber-700">Format: handle@bank (letters, digits, ., -, _)</p>
                  ) : upiLiveValid ? (
                    <p className="mt-1.5 text-xs text-emerald-700">Valid VPA format</p>
                  ) : (
                    <p className="mt-1.5 text-xs text-slate-400">Example: drivecafe@okhdfcbank</p>
                  )}
                </div>

                <div>
                  <label htmlFor="driveqr-payee-input" className="block text-xs font-medium text-slate-700">
                    Payee / Merchant Name
                  </label>
                  <input
                    id="driveqr-payee-input"
                    type="text"
                    value={payeeName}
                    onChange={(e) => {
                      setPayeeName(e.target.value);
                      setFieldErrors((prev) => {
                        const next = {...prev};
                        delete next.payeeName;
                        return next;
                      });
                    }}
                    placeholder="Drive Cafe & Bakery"
                    className={`mt-1.5 block w-full rounded-lg border px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
                      fieldErrors.payeeName
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-500/20'
                        : 'border-slate-200 focus:border-teal-600 focus:ring-teal-600/20'
                    }`}
                  />
                  {fieldErrors.payeeName ? (
                    <p className="mt-1.5 text-xs text-red-600">{fieldErrors.payeeName}</p>
                  ) : (
                    <p className="mt-1.5 text-xs text-slate-400">Displayed inside the payer&apos;s UPI app</p>
                  )}
                </div>
              </div>

              {/* Amount Input */}
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="driveqr-amount-input" className="block text-xs font-medium text-slate-700">
                    Amount (INR)
                  </label>
                  <span className="text-xs text-slate-400 tabular-nums">Min ₹0.01 · Max ₹1,00,000</span>
                </div>

                <div className="mt-1.5 relative">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-sm font-mono text-slate-500">
                    ₹
                  </span>
                  <input
                    id="driveqr-amount-input"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0.01"
                    max="100000"
                    value={amountInput}
                    onChange={(e) => {
                      setAmountInput(e.target.value);
                      setFieldErrors((prev) => {
                        const next = {...prev};
                        delete next.amount;
                        return next;
                      });
                    }}
                    placeholder="0.00"
                    className={`block w-full rounded-lg border pl-8 pr-4 py-2.5 text-base font-semibold font-mono tabular-nums text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
                      fieldErrors.amount
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-500/20'
                        : 'border-slate-200 focus:border-teal-600 focus:ring-teal-600/20'
                    }`}
                  />
                </div>
                {fieldErrors.amount && <p className="mt-1.5 text-xs text-red-600">{fieldErrors.amount}</p>}
              </div>

              {/* Note & Size Row */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                <div className="sm:col-span-8">
                  <label htmlFor="driveqr-note-input" className="block text-xs font-medium text-slate-700">
                    Transaction Note (Optional)
                  </label>
                  <input
                    id="driveqr-note-input"
                    type="text"
                    maxLength={160}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Order #402 — Counter pickup"
                    className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>

                <div className="sm:col-span-4">
                  <span className="block text-xs font-medium text-slate-700">QR Resolution</span>
                  <div className="mt-1.5 flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {QR_SIZES.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setQrSize(sz)}
                        className={`flex-1 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          qrSize === sz
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {sz}px
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Save Profile Option & Submit */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-2 border-t border-slate-100">
                <label className="inline-flex items-center gap-2.5 text-sm text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={saveProfile}
                    onChange={(e) => setSaveProfile(e.target.checked)}
                    disabled={merchants.some((m) => m.upiId.toLowerCase() === upiId.trim().toLowerCase())}
                    className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <UserPlus className="h-4 w-4 text-slate-400" />
                  <span>Save as merchant profile</span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      <span>Saving &amp; Generating...</span>
                    </>
                  ) : (
                    <>
                      <QrCode className="h-4 w-4" />
                      <span>Generate Payment QR</span>
                    </>
                  )}
                </button>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
                >
                  {errorMessage}
                </div>
              )}
            </form>
          </div>
        </div>

        {/* Right: Live Scannable UPI QR Card */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          {activeTransaction ? (
            <>
              <div>
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <StatusLabel status={activeTransaction.status} />
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-slate-900 truncate">
                      {activeTransaction.payeeName}
                    </h3>
                    <p className="text-xs font-mono text-slate-500 truncate">{activeTransaction.upiId}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-slate-500">Locked Amount</p>
                    <p className="text-xl font-semibold text-slate-900 font-mono tabular-nums">
                      {formatInr(activeTransaction.amount)}
                    </p>
                  </div>
                </div>

                {activeTransaction.status === 'PAID' ? (
                  <div className="mt-5 space-y-4">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 text-center">
                      <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
                      <h4 className="mt-2.5 text-base font-semibold text-slate-900">
                        Payment Recorded in Database
                      </h4>
                      <p className="mt-1 text-xs text-slate-600">
                        Settled by <span className="font-medium text-slate-900">{activeTransaction.payerName}</span>
                      </p>
                    </div>

                    <dl className="divide-y divide-slate-100 border border-slate-200 rounded-lg text-xs">
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <dt className="text-slate-500">Transaction Ref</dt>
                        <dd className="font-mono font-medium text-slate-900 truncate">{activeTransaction.txnRef}</dd>
                      </div>
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <dt className="text-slate-500">Customer UPI ID</dt>
                        <dd className="font-mono text-slate-900 truncate">{activeTransaction.payerUpiId}</dd>
                      </div>
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <dt className="text-slate-500">UTR Number</dt>
                        <dd className="font-mono font-semibold text-emerald-700">{activeTransaction.utrNumber}</dd>
                      </div>
                      {activeTransaction.paidAt && (
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                          <dt className="text-slate-500">Settled At</dt>
                          <dd className="tabular-nums text-slate-700">{formatTimestamp(activeTransaction.paidAt)}</dd>
                        </div>
                      )}
                    </dl>
                  </div>
                ) : (
                  <div className="mt-5 flex flex-col items-center">
                    <div className="p-3 bg-white border border-slate-200 rounded-xl">
                      <img
                        src={activeQrImageUrl}
                        alt={`UPI QR code for ${activeTransaction.payeeName} of ${formatInr(activeTransaction.amount)}`}
                        className="h-52 w-52 object-contain"
                      />
                    </div>

                    <div className="mt-4 w-full space-y-1 text-center">
                      <p className="text-xs font-mono text-slate-700 truncate" title={activeTransaction.txnRef}>
                        Ref: {activeTransaction.txnRef}
                      </p>
                      {activeTransaction.note && (
                        <p className="text-xs text-slate-500 truncate" title={activeTransaction.note}>
                          {activeTransaction.note}
                        </p>
                      )}
                      <div className="pt-1 flex items-center justify-center gap-2 text-xs text-slate-400">
                        <span>NPCI UPI 2.0</span>
                        <span aria-hidden="true">·</span>
                        <span>INR</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{activeQrSize}×{activeQrSize}px</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 space-y-2.5">
                {activeTransaction.status === 'GENERATED' && (
                  <button
                    type="button"
                    onClick={() => onOpenCustomerPay(activeTransaction)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>Customer Scan &amp; Pay</span>
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyUri}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedUri ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Copied Link</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy UPI Link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4">
              <div className="h-14 w-14 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400">
                <QrCode className="h-7 w-7" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-slate-900">Ready to Generate</h3>
              <p className="mt-1.5 max-w-xs text-sm text-slate-500">
                Enter a valid UPI ID, payee name, and INR amount to store a unique transaction and generate a scannable payment QR code.
              </p>
              <div className="mt-5 flex items-center gap-2 text-xs text-slate-400">
                <span>GPay</span>
                <span aria-hidden="true">·</span>
                <span>PhonePe</span>
                <span aria-hidden="true">·</span>
                <span>Paytm</span>
                <span aria-hidden="true">·</span>
                <span>BHIM</span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Recent QR & Payment Database Ledger */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Recent Transactions in Database</h3>
            <p className="text-xs text-slate-500">
              Unique QR codes generated and customer payment settlements synced live with Cloud Firestore
            </p>
          </div>
          <button
            type="button"
            onClick={onViewAllTransactions}
            className="text-xs font-medium text-teal-700 hover:text-teal-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            View full ledger
          </button>
        </div>

        {loadingData ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3].map((row) => (
              <div key={row} className="px-6 py-3.5 flex items-center justify-between gap-4 animate-pulse">
                <div className="h-4 w-44 bg-slate-100 rounded" />
                <div className="h-4 w-32 bg-slate-100 rounded" />
                <div className="h-4 w-20 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-700">No QR transactions stored yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Generate your first payment QR above. Each QR creates a unique transaction record and updates live when the customer scans and pays.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-6 pr-3">Unique Ref</th>
                  <th className="py-2.5 px-3">Merchant &amp; UPI ID</th>
                  <th className="py-2.5 px-3">Customer / UTR</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Created</th>
                  <th className="py-2.5 pl-3 pr-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {transactions.slice(0, 8).map((txn) => (
                  <tr key={txn.txnRef} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 pl-6 pr-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {txn.txnRef}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900 leading-tight">{txn.payeeName}</div>
                      <div className="text-xs font-mono text-slate-500">{txn.upiId}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      {txn.status === 'PAID' ? (
                        <div>
                          <div className="text-xs font-medium text-slate-900">{txn.payerName}</div>
                          <div className="text-xs font-mono text-slate-500">UTR: {txn.utrNumber}</div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Awaiting scan</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                      {formatInr(txn.amount)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <StatusLabel status={txn.status} />
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatTimestamp(txn.createdAt)}
                    </td>
                    <td className="py-2.5 pl-3 pr-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onRedisplayTransaction(txn)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5 text-slate-500" />
                          <span>View</span>
                        </button>
                        {txn.status === 'GENERATED' && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenCustomerPay(txn)}
                              className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Smartphone className="h-3.5 w-3.5" />
                              <span>Scan &amp; Pay</span>
                            </button>
                            <button
                              type="button"
                              disabled={expiringTxnRef === txn.txnRef}
                              onClick={() => handleExpire(txn.txnRef)}
                              title="Expire QR"
                              className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1 text-slate-400 hover:text-red-600 hover:border-red-200 cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function StatusLabel({status}: {status: QrTransactionStatus}) {
  if (status === 'PAID') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>Paid</span>
      </span>
    );
  }
  if (status === 'EXPIRED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600">
        <XCircle className="h-3.5 w-3.5 shrink-0" />
        <span>Expired</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
      <Clock className="h-3.5 w-3.5 shrink-0" />
      <span>Awaiting Payment</span>
    </span>
  );
}
