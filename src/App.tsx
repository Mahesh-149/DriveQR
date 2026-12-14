import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Download,
  LogOut,
  QrCode,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './lib/firebase';
import {
  buildQrImageUrl,
  createMerchantInDb,
  createQrTransactionInDb,
  deleteMerchantInDb,
  expireQrTransactionInDb,
  isValidUpiId,
  subscribeMerchants,
  subscribePayments,
  subscribeTransactions,
  type CustomerPaymentRecord,
  type DriveQrTransaction,
  type MerchantProfile,
} from './lib/driveqrDb';
import { CustomerPayModal } from './components/CustomerPayModal';

const QR_EXPIRY_MS = 5 * 60 * 1000;

function formatCountdown(ms: number): string {
  const clamped = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatShortTime(ms: number): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

type Step = 1 | 2 | 3;
type SlideDir = 'forward' | 'back';
type TxnFilter = 'ALL' | 'PAID' | 'GENERATED' | 'EXPIRED';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [merchants, setMerchants] = useState<MerchantProfile[]>([]);
  const [transactions, setTransactions] = useState<DriveQrTransaction[]>([]);
  const [payments, setPayments] = useState<CustomerPaymentRecord[]>([]);
  const [dbError, setDbError] = useState('');

  // 3-step sliding flow: 1 = Add UPI ID, 2 = Payment, 3 = Your QR
  const [step, setStep] = useState<Step>(1);
  const [slideDir, setSlideDir] = useState<SlideDir>('forward');

  // Step 1 form state
  const [selectedMerchantId, setSelectedMerchantId] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [defaultNote, setDefaultNote] = useState('');
  const [savingMerchant, setSavingMerchant] = useState(false);
  const [step1Error, setStep1Error] = useState('');

  // Step 2 form state (custom amount only — no preset buttons)
  const [amountInput, setAmountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [generatingQr, setGeneratingQr] = useState(false);
  const [step2Error, setStep2Error] = useState('');

  // Step 3 active QR transaction + 5-minute countdown
  const [activeTxnRef, setActiveTxnRef] = useState<string | null>(null);
  const [fallbackTxn, setFallbackTxn] = useState<DriveQrTransaction | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(QR_EXPIRY_MS);
  const [copiedUri, setCopiedUri] = useState(false);
  const [settlingTxn, setSettlingTxn] = useState<DriveQrTransaction | null>(null);
  const autoExpiredRefs = useRef<Set<string>>(new Set());

  // Transactions history panel
  const [showHistory, setShowHistory] = useState(false);
  const [txnFilter, setTxnFilter] = useState<TxnFilter>('ALL');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid) {
      setMerchants([]);
      setTransactions([]);
      setPayments([]);
      return;
    }

    setDbError('');
    const unsubMerchants = subscribeMerchants(uid, setMerchants, (err) => setDbError(err.message));
    const unsubTransactions = subscribeTransactions(uid, setTransactions, (err) =>
      setDbError(err.message)
    );
    const unsubPayments = subscribePayments(uid, setPayments, (err) => setDbError(err.message));

    return () => {
      unsubMerchants();
      unsubTransactions();
      unsubPayments();
    };
  }, [authReady, uid]);

  // Pre-fill active merchant when merchants load for the first time
  useEffect(() => {
    if (merchants.length > 0 && !upiId && !payeeName) {
      const first = merchants[0];
      setSelectedMerchantId(first.id);
      setPayeeName(first.payeeName);
      setUpiId(first.upiId);
      setDefaultNote(first.defaultNote);
      setNoteInput(first.defaultNote);
    }
  }, [merchants, upiId, payeeName]);

  const activeTransaction = useMemo(() => {
    if (!activeTxnRef) return null;
    const live = transactions.find((t) => t.txnRef === activeTxnRef);
    if (live) return live;
    if (fallbackTxn && fallbackTxn.txnRef === activeTxnRef) return fallbackTxn;
    return null;
  }, [activeTxnRef, transactions, fallbackTxn]);

  // 5-minute countdown timer synced to activeTransaction.createdAtMs
  useEffect(() => {
    if (!activeTransaction) {
      setRemainingMs(0);
      return;
    }

    if (activeTransaction.status !== 'GENERATED') {
      setRemainingMs(0);
      return;
    }

    const computeRemaining = () => {
      const elapsed = Date.now() - activeTransaction.createdAtMs;
      return Math.max(0, Math.min(QR_EXPIRY_MS, QR_EXPIRY_MS - elapsed));
    };

    const tick = () => {
      const left = computeRemaining();
      setRemainingMs(left);

      if (left <= 0 && !autoExpiredRefs.current.has(activeTransaction.txnRef)) {
        autoExpiredRefs.current.add(activeTransaction.txnRef);
        void expireQrTransactionInDb(activeTransaction.txnRef).catch((err) => {
          console.error('Auto-expire failed:', err);
        });
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [activeTransaction?.txnRef, activeTransaction?.status, activeTransaction?.createdAtMs]);

  const isQrExpired =
    activeTransaction !== null &&
    (activeTransaction.status === 'EXPIRED' ||
      (activeTransaction.status === 'GENERATED' && remainingMs <= 0));

  const isQrPaid = activeTransaction !== null && activeTransaction.status === 'PAID';
  const isQrActive =
    activeTransaction !== null && activeTransaction.status === 'GENERATED' && remainingMs > 0;

  const filteredTransactions = useMemo(() => {
    if (txnFilter === 'ALL') return transactions;
    return transactions.filter((t) => t.status === txnFilter);
  }, [transactions, txnFilter]);

  const totalPaidAmount = useMemo(
    () => payments.reduce((sum, p) => sum + p.amount, 0),
    [payments]
  );

  function goToStep(next: Step) {
    if (next === step) return;
    setSlideDir(next > step ? 'forward' : 'back');
    setStep(next);
  }

  async function handleGoogleSignIn() {
    setAuthError('');
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
    setActiveTxnRef(null);
    setFallbackTxn(null);
    setStep(1);
  }

  async function handleStep1Submit(e: React.FormEvent) {
    e.preventDefault();
    setStep1Error('');

    const trimmedName = payeeName.trim();
    const trimmedUpi = upiId.trim().toLowerCase();
    const trimmedNote = defaultNote.trim();

    if (!trimmedName) {
      setStep1Error('Enter your business or payee name.');
      return;
    }
    if (!isValidUpiId(trimmedUpi)) {
      setStep1Error('Enter a valid UPI ID (for example: store@okaxis).');
      return;
    }

    const existingMatch = merchants.find(
      (m) => m.upiId.toLowerCase() === trimmedUpi && m.payeeName === trimmedName
    );

    if (existingMatch) {
      setSelectedMerchantId(existingMatch.id);
      setNoteInput(trimmedNote || existingMatch.defaultNote);
      goToStep(2);
      return;
    }

    setSavingMerchant(true);
    try {
      const created = await createMerchantInDb({
        payeeName: trimmedName,
        upiId: trimmedUpi,
        defaultNote: trimmedNote,
      });
      setSelectedMerchantId(created.id);
      setNoteInput(created.defaultNote);
      goToStep(2);
    } catch (err) {
      setStep1Error(err instanceof Error ? err.message : 'Could not save UPI ID.');
    } finally {
      setSavingMerchant(false);
    }
  }

  function handleSelectSavedMerchant(m: MerchantProfile) {
    setSelectedMerchantId(m.id);
    setPayeeName(m.payeeName);
    setUpiId(m.upiId);
    setDefaultNote(m.defaultNote);
    setNoteInput(m.defaultNote);
    setStep1Error('');
    goToStep(2);
  }

  async function handleDeleteMerchant(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    try {
      await deleteMerchantInDb(id);
      if (selectedMerchantId === id) {
        setSelectedMerchantId('');
      }
    } catch (err) {
      setStep1Error(err instanceof Error ? err.message : 'Could not remove UPI profile.');
    }
  }

  async function handleGenerateQr(e: React.FormEvent) {
    e.preventDefault();
    setStep2Error('');

    const parsedAmount = Number(amountInput);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 100000) {
      setStep2Error('Enter a valid amount between ₹1 and ₹1,00,000.');
      return;
    }
    if (!isValidUpiId(upiId) || !payeeName.trim()) {
      setStep2Error('Please add a valid UPI ID first.');
      goToStep(1);
      return;
    }

    setGeneratingQr(true);
    try {
      const created = await createQrTransactionInDb({
        merchantId: selectedMerchantId,
        upiId,
        payeeName,
        amount: parsedAmount,
        note: noteInput,
      });
      setFallbackTxn(created);
      setActiveTxnRef(created.txnRef);
      setRemainingMs(QR_EXPIRY_MS);
      setCopiedUri(false);
      goToStep(3);
    } catch (err) {
      setStep2Error(err instanceof Error ? err.message : 'Failed to generate QR transaction.');
    } finally {
      setGeneratingQr(false);
    }
  }

  async function handleCopyUpiUri() {
    if (!activeTransaction) return;
    try {
      await navigator.clipboard.writeText(activeTransaction.upiUri);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      // Clipboard blocked in iframe fallback ignored silently
    }
  }

  function handleDownloadPng() {
    if (!activeTransaction) return;
    const url = buildQrImageUrl({
      upiId: activeTransaction.upiId,
      payeeName: activeTransaction.payeeName,
      amount: activeTransaction.amount,
      txnRef: activeTransaction.txnRef,
      note: activeTransaction.note,
      size: 400,
    });
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeTransaction.txnRef}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function handleReopenTransaction(txn: DriveQrTransaction) {
    setFallbackTxn(txn);
    setActiveTxnRef(txn.txnRef);
    setPayeeName(txn.payeeName);
    setUpiId(txn.upiId);
    setAmountInput(String(txn.amount));
    setNoteInput(txn.note);
    setCopiedUri(false);
    goToStep(3);
  }

  const canGoPrev = step > 1;
  const canGoNext =
    (step === 1 && isValidUpiId(upiId) && payeeName.trim().length > 0) ||
    (step === 2 && activeTransaction !== null);

  const stepTitle = step === 1 ? 'Add UPI ID' : step === 2 ? 'Payment' : 'Your QR';

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#f4f6f3] flex items-center justify-center p-4">
        <p className="text-sm font-medium text-[#5b6b63]">Loading DriveQR...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#f4f6f3] text-[#14231c] flex items-center justify-center p-4">
        <div className="w-full max-w-[420px] bg-white border border-[#d5ddd7] rounded-2xl p-7 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0b6b4f] text-white flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">DriveQR</h1>
          </div>

          <p className="mt-4 text-sm text-[#5b6b63] leading-relaxed">
            Collect exact-amount UPI payments with scannable dynamic QR codes and automatic
            transaction storage.
          </p>

          {authError && (
            <p className="mt-4 text-xs font-medium text-[#b42318]" role="alert">
              {authError}
            </p>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={authLoading}
            className="mt-6 w-full min-h-[46px] rounded-xl bg-[#0b6b4f] hover:bg-[#08553e] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            {authLoading ? 'Signing in...' : 'Continue with Google'}
          </button>
        </div>
      </div>
    );
  }

  const qrImageSrc = activeTransaction
    ? buildQrImageUrl({
        upiId: activeTransaction.upiId,
        payeeName: activeTransaction.payeeName,
        amount: activeTransaction.amount,
        txnRef: activeTransaction.txnRef,
        note: activeTransaction.note,
        size: 280,
      })
    : '';

  return (
    <div className="min-h-screen bg-[#f4f6f3] text-[#14231c] flex flex-col items-center px-4 py-6 sm:py-10">
      {/* Top compact bar */}
      <header className="w-full max-w-[440px] flex items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-[#0b6b4f] text-white flex items-center justify-center">
            <QrCode className="w-4 h-4" />
          </div>
          <span className="text-base font-bold tracking-tight whitespace-nowrap">DriveQR</span>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="min-h-[40px] px-2.5 rounded-lg text-xs font-semibold text-[#5b6b63] hover:text-[#14231c] hover:bg-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="max-w-[140px] truncate">{user.displayName || user.email}</span>
          <LogOut className="w-3.5 h-3.5 shrink-0" />
        </button>
      </header>

      {/* Main 3-step sliding card */}
      <main className="w-full max-w-[440px] bg-white border border-[#d5ddd7] rounded-2xl shadow-sm overflow-hidden">
        {/* Card header with < Step Title > arrows */}
        <div className="px-5 py-4 border-b border-[#d5ddd7] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => canGoPrev && goToStep((step - 1) as Step)}
            disabled={!canGoPrev}
            aria-label="Previous step"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#14231c] hover:bg-[#f4f6f3] disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-default"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="text-center">
            <h1 className="text-base font-bold tracking-tight text-[#14231c]">{stepTitle}</h1>
            <p className="text-xs text-[#5b6b63] tabular-nums">Step {step} of 3</p>
          </div>

          <button
            type="button"
            onClick={() => canGoNext && goToStep((step + 1) as Step)}
            disabled={!canGoNext}
            aria-label="Next step"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#14231c] hover:bg-[#f4f6f3] disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-default"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {dbError && (
          <div className="px-5 py-2.5 bg-[#fef2f2] border-b border-[#fecaca] text-xs text-[#b42318]">
            {dbError}
          </div>
        )}

        {/* Step body with directional slide transition */}
        <div
          key={step}
          className={`p-6 ${slideDir === 'forward' ? 'animate-slide-right' : 'animate-slide-left'}`}
        >
          {/* STEP 1: Add UPI ID */}
          {step === 1 && (
            <div>
              <form onSubmit={handleStep1Submit} className="space-y-4">
                <div>
                  <label htmlFor="payee-name" className="block text-xs font-semibold text-[#14231c] mb-1.5">
                    Payee / Business Name
                  </label>
                  <input
                    id="payee-name"
                    type="text"
                    value={payeeName}
                    onChange={(e) => setPayeeName(e.target.value)}
                    placeholder="e.g. Drive Cafe"
                    maxLength={80}
                    required
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#d5ddd7] bg-white text-sm text-[#14231c] placeholder:text-[#5b6b63]/60 focus:outline-none focus:border-[#0b6b4f]"
                  />
                </div>

                <div>
                  <label htmlFor="upi-id" className="block text-xs font-semibold text-[#14231c] mb-1.5">
                    UPI ID (VPA)
                  </label>
                  <input
                    id="upi-id"
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="e.g. merchant@okaxis"
                    maxLength={120}
                    required
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#d5ddd7] bg-white text-sm font-mono text-[#14231c] placeholder:text-[#5b6b63]/60 focus:outline-none focus:border-[#0b6b4f]"
                  />
                </div>

                <div>
                  <label htmlFor="default-note" className="block text-xs font-semibold text-[#14231c] mb-1.5">
                    Default Note <span className="font-normal text-[#5b6b63]">(optional)</span>
                  </label>
                  <input
                    id="default-note"
                    type="text"
                    value={defaultNote}
                    onChange={(e) => setDefaultNote(e.target.value)}
                    placeholder="e.g. Order payment"
                    maxLength={100}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#d5ddd7] bg-white text-sm text-[#14231c] placeholder:text-[#5b6b63]/60 focus:outline-none focus:border-[#0b6b4f]"
                  />
                </div>

                {step1Error && (
                  <p className="text-xs font-medium text-[#b42318]" role="alert">
                    {step1Error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingMerchant}
                  className="w-full min-h-[46px] rounded-xl bg-[#0b6b4f] hover:bg-[#08553e] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {savingMerchant ? 'Saving...' : 'Continue to Payment'}
                </button>
              </form>

              {merchants.length > 0 && (
                <div className="mt-6 pt-5 border-t border-[#d5ddd7]">
                  <p className="text-xs font-semibold text-[#5b6b63] mb-2.5">Saved UPI IDs</p>
                  <div className="divide-y divide-[#d5ddd7]/70">
                    {merchants.map((m) => (
                      <div
                        key={m.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSelectSavedMerchant(m)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectSavedMerchant(m);
                          }
                        }}
                        className="py-2.5 flex items-center justify-between gap-3 hover:bg-[#f4f6f3]/70 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#14231c] truncate">
                            {m.payeeName}
                          </p>
                          <p className="text-xs font-mono text-[#5b6b63] truncate">{m.upiId}</p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteMerchant(e, m.id)}
                          aria-label={`Remove ${m.payeeName}`}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5b6b63] hover:text-[#b42318] hover:bg-[#fef2f2] transition-colors shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: Payment Amount (No suggested preset amounts) */}
          {step === 2 && (
            <form onSubmit={handleGenerateQr} className="space-y-5">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#d5ddd7]">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#14231c] truncate">{payeeName}</p>
                  <p className="text-xs font-mono text-[#5b6b63] truncate">{upiId}</p>
                </div>
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="text-xs font-semibold text-[#0b6b4f] hover:text-[#08553e] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Change
                </button>
              </div>

              <div>
                <label htmlFor="payment-amount" className="block text-xs font-semibold text-[#14231c] mb-1.5">
                  Amount (INR)
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-4 text-xl font-bold text-[#5b6b63] select-none">
                    ₹
                  </span>
                  <input
                    id="payment-amount"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="1"
                    max="100000"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="0.00"
                    required
                    autoFocus
                    className="w-full min-h-[54px] pl-9 pr-4 rounded-xl border border-[#d5ddd7] bg-white text-2xl font-bold font-mono tabular-nums text-[#14231c] placeholder:text-[#5b6b63]/40 focus:outline-none focus:border-[#0b6b4f]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="payment-note" className="block text-xs font-semibold text-[#14231c] mb-1.5">
                  Payment Note <span className="font-normal text-[#5b6b63]">(optional)</span>
                </label>
                <input
                  id="payment-note"
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="e.g. Table 4 / Invoice #102"
                  maxLength={100}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#d5ddd7] bg-white text-sm text-[#14231c] placeholder:text-[#5b6b63]/60 focus:outline-none focus:border-[#0b6b4f]"
                />
              </div>

              {step2Error && (
                <p className="text-xs font-medium text-[#b42318]" role="alert">
                  {step2Error}
                </p>
              )}

              <button
                type="submit"
                disabled={generatingQr}
                className="w-full min-h-[48px] rounded-xl bg-[#0b6b4f] hover:bg-[#08553e] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {generatingQr ? 'Generating QR...' : 'Generate QR'}
              </button>
            </form>
          )}

          {/* STEP 3: Your QR + 5-Minute Countdown Timer Below QR */}
          {step === 3 && activeTransaction && (
            <div className="text-center">
              <p className="text-2xl font-bold font-mono tabular-nums text-[#14231c]">
                {formatInr(activeTransaction.amount)}
              </p>
              <p className="mt-1 text-sm font-semibold text-[#14231c] truncate">
                {activeTransaction.payeeName}
              </p>
              <p className="text-xs font-mono text-[#5b6b63] truncate">{activeTransaction.upiId}</p>

              {/* QR Code Frame */}
              <div className="mt-5 flex justify-center">
                <div className="relative p-3 bg-white border border-[#d5ddd7] rounded-2xl">
                  <img
                    src={qrImageSrc}
                    alt={`UPI QR code for ${formatInr(activeTransaction.amount)} to ${activeTransaction.payeeName}`}
                    width={240}
                    height={240}
                    className={`w-[240px] h-[240px] block rounded-lg transition-opacity ${
                      isQrExpired ? 'opacity-25' : 'opacity-100'
                    }`}
                  />
                  {isQrExpired && (
                    <div className="absolute inset-0 flex items-center justify-center p-4">
                      <span className="px-3 py-1.5 rounded-lg bg-white/95 border border-[#fecaca] text-xs font-bold text-[#b42318]">
                        QR Expired
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* 5-Minute Countdown Timer Directly Below QR Code */}
              <div className="mt-3.5 flex items-center justify-center gap-1.5 text-sm">
                {isQrActive && (
                  <div
                    className={`flex items-center justify-center gap-1.5 font-semibold ${
                      remainingMs < 60_000 ? 'text-[#9a6700]' : 'text-[#0b6b4f]'
                    }`}
                    aria-live="polite"
                  >
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>Expires in</span>
                    <span className="font-mono tabular-nums">{formatCountdown(remainingMs)}</span>
                  </div>
                )}

                {isQrExpired && (
                  <div className="flex items-center justify-center gap-1.5 font-semibold text-[#b42318]">
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>QR expired</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">00:00</span>
                  </div>
                )}

                {isQrPaid && (
                  <div className="flex items-center justify-center gap-1.5 font-semibold text-[#0b6b4f]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Payment received</span>
                  </div>
                )}
              </div>

              {/* Clean unboxed transaction metadata */}
              <p className="mt-1.5 text-xs text-[#5b6b63] font-mono tabular-nums">
                Ref: {activeTransaction.txnRef}
              </p>

              {isQrPaid && activeTransaction.payerName && (
                <p className="mt-1 text-xs text-[#5b6b63]">
                  Paid by {activeTransaction.payerName}
                  {activeTransaction.utrNumber ? ` · UTR ${activeTransaction.utrNumber}` : ''}
                </p>
              )}

              {isQrActive && (
                <p className="mt-2 text-xs text-[#5b6b63]">
                  Scan with any UPI app within 5 minutes to pay the locked amount.
                </p>
              )}

              {isQrExpired && (
                <p className="mt-2 text-xs text-[#5b6b63]">
                  This QR code timed out after 5 minutes. Generate a fresh QR to accept payment.
                </p>
              )}

              {/* Primary + Secondary Actions */}
              <div className="mt-5 space-y-2.5">
                {isQrActive && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSettlingTxn(activeTransaction)}
                      className="w-full min-h-[46px] rounded-xl bg-[#0b6b4f] hover:bg-[#08553e] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Customer Scanned & Paid
                    </button>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={handleDownloadPng}
                        className="min-h-[42px] rounded-xl border border-[#d5ddd7] bg-white hover:bg-[#f4f6f3] text-xs font-semibold text-[#14231c] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download PNG
                      </button>

                      <button
                        type="button"
                        onClick={handleCopyUpiUri}
                        className="min-h-[42px] rounded-xl border border-[#d5ddd7] bg-white hover:bg-[#f4f6f3] text-xs font-semibold text-[#14231c] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        {copiedUri ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#0b6b4f]" />
                            Copied Link
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy UPI Link
                          </>
                        )}
                      </button>
                    </div>
                  </>
                )}

                {isQrExpired && (
                  <button
                    type="button"
                    onClick={() => goToStep(2)}
                    className="w-full min-h-[46px] rounded-xl bg-[#0b6b4f] hover:bg-[#08553e] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Generate New QR
                  </button>
                )}

                {isQrPaid && (
                  <button
                    type="button"
                    onClick={() => {
                      setAmountInput('');
                      goToStep(2);
                    }}
                    className="w-full min-h-[46px] rounded-xl bg-[#0b6b4f] hover:bg-[#08553e] text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Collect New Payment
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Transactions History Drawer Toggle */}
      <section className="w-full max-w-[440px] mt-4">
        <button
          type="button"
          onClick={() => setShowHistory((prev) => !prev)}
          className="w-full min-h-[46px] px-4 rounded-2xl bg-white border border-[#d5ddd7] flex items-center justify-between text-sm font-semibold text-[#14231c] hover:bg-[#fafbfa] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <span>Transactions</span>
            <span className="text-xs font-mono tabular-nums text-[#5b6b63]">
              {transactions.length} · {formatInr(totalPaidAmount)} paid
            </span>
          </span>
          {showHistory ? (
            <ChevronUp className="w-4 h-4 text-[#5b6b63]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#5b6b63]" />
          )}
        </button>

        {showHistory && (
          <div className="mt-2 bg-white border border-[#d5ddd7] rounded-2xl p-4 shadow-sm">
            {/* Filter segmented control */}
            <div className="flex items-center gap-1 p-1 bg-[#f4f6f3] rounded-xl mb-3">
              {(['ALL', 'PAID', 'GENERATED', 'EXPIRED'] as TxnFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTxnFilter(f)}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    txnFilter === f
                      ? 'bg-white text-[#14231c] shadow-xs'
                      : 'text-[#5b6b63] hover:text-[#14231c]'
                  }`}
                >
                  {f === 'ALL'
                    ? 'All'
                    : f === 'PAID'
                    ? 'Paid'
                    : f === 'GENERATED'
                    ? 'Pending'
                    : 'Expired'}
                </button>
              ))}
            </div>

            {filteredTransactions.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#5b6b63]">
                No transactions stored yet.
              </p>
            ) : (
              <div className="divide-y divide-[#d5ddd7]/70">
                {filteredTransactions.map((txn) => {
                  const expiredByClock =
                    txn.status === 'GENERATED' &&
                    Date.now() - txn.createdAtMs >= QR_EXPIRY_MS;
                  const statusLabel =
                    txn.status === 'PAID'
                      ? 'Paid'
                      : txn.status === 'EXPIRED' || expiredByClock
                      ? 'Expired'
                      : 'Pending';
                  const statusColor =
                    statusLabel === 'Paid'
                      ? 'text-[#0b6b4f]'
                      : statusLabel === 'Expired'
                      ? 'text-[#b42318]'
                      : 'text-[#9a6700]';

                  return (
                    <div
                      key={txn.txnRef}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => handleReopenTransaction(txn)}
                        className="min-w-0 flex-1 text-left cursor-pointer group"
                      >
                        <div className="flex items-center gap-2 text-sm font-bold text-[#14231c] font-mono tabular-nums">
                          <span>{formatInr(txn.amount)}</span>
                          <span aria-hidden="true" className="text-[#5b6b63] font-normal">
                            ·
                          </span>
                          <span className={`text-xs font-sans font-semibold ${statusColor}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#5b6b63] truncate group-hover:text-[#14231c] transition-colors">
                          {txn.payeeName} · {txn.txnRef}
                        </p>
                        <p className="text-[11px] text-[#5b6b63] tabular-nums">
                          {formatShortTime(txn.createdAtMs)}
                          {txn.payerName ? ` · ${txn.payerName}` : ''}
                          {txn.utrNumber ? ` · ${txn.utrNumber}` : ''}
                        </p>
                      </button>

                      {statusLabel === 'Pending' && (
                        <button
                          type="button"
                          onClick={() => setSettlingTxn(txn)}
                          className="min-h-[36px] px-3 rounded-lg bg-[#0b6b4f] hover:bg-[#08553e] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Mark Paid
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {settlingTxn && (
        <CustomerPayModal
          transaction={settlingTxn}
          onClose={() => setSettlingTxn(null)}
          onSettled={() => setSettlingTxn(null)}
        />
      )}
    </div>
  );
}
