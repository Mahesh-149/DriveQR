import {useMemo, useState} from 'react';
import {ChevronLeft, ChevronRight, Eye, RotateCcw, Search, Smartphone, X} from 'lucide-react';
import {formatInr, formatTimestamp} from '../lib/api';
import type {PaymentRecord, QrTransaction, QrTransactionStatus} from '../types/driveqr';
import {StatusLabel} from './QrGeneratorView';

interface TransactionsViewProps {
  transactions: QrTransaction[];
  payments: PaymentRecord[];
  loading: boolean;
  onOpenCustomerPay: (txn: QrTransaction) => void;
  onExpireTransaction: (txnRef: string) => Promise<void>;
  onRedisplayTransaction: (txn: QrTransaction) => void;
}

const PAGE_SIZE = 12;

const STATUS_TABS: {label: string; value: QrTransactionStatus | ''}[] = [
  {label: 'All', value: ''},
  {label: 'Awaiting Payment', value: 'GENERATED'},
  {label: 'Paid', value: 'PAID'},
  {label: 'Expired', value: 'EXPIRED'},
];

export function TransactionsView({
  transactions,
  payments,
  loading,
  onOpenCustomerPay,
  onExpireTransaction,
  onRedisplayTransaction,
}: TransactionsViewProps) {
  const [ledgerMode, setLedgerMode] = useState<'transactions' | 'payments'>('transactions');
  const [upiSearch, setUpiSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<QrTransactionStatus | ''>('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(0);
  const [expiringTxnRef, setExpiringTxnRef] = useState<string | null>(null);

  const filteredTransactions = useMemo(() => {
    const q = upiSearch.trim().toLowerCase();
    const minVal = minAmount.trim() !== '' ? Number(minAmount) : null;
    const maxVal = maxAmount.trim() !== '' ? Number(maxAmount) : null;
    const fromMs = fromDate ? Date.parse(fromDate) : NaN;
    const toMs = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : NaN;

    return transactions.filter((txn) => {
      if (
        q &&
        !txn.upiId.toLowerCase().includes(q) &&
        !txn.payeeName.toLowerCase().includes(q) &&
        !txn.txnRef.toLowerCase().includes(q) &&
        !(txn.payerName ?? '').toLowerCase().includes(q) &&
        !(txn.payerUpiId ?? '').toLowerCase().includes(q) &&
        !(txn.utrNumber ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      if (statusFilter && txn.status !== statusFilter) return false;
      if (minVal !== null && Number.isFinite(minVal) && txn.amount < minVal) return false;
      if (maxVal !== null && Number.isFinite(maxVal) && txn.amount > maxVal) return false;
      const createdMs = Date.parse(txn.createdAt);
      if (!Number.isNaN(fromMs) && createdMs < fromMs) return false;
      if (!Number.isNaN(toMs) && createdMs > toMs) return false;
      return true;
    });
  }, [transactions, upiSearch, statusFilter, minAmount, maxAmount, fromDate, toDate]);

  const filteredPayments = useMemo(() => {
    const q = upiSearch.trim().toLowerCase();
    return payments.filter((p) => {
      if (
        q &&
        !p.txnRef.toLowerCase().includes(q) &&
        !p.merchantUpiId.toLowerCase().includes(q) &&
        !p.payerUpiId.toLowerCase().includes(q) &&
        !p.payerName.toLowerCase().includes(q) &&
        !p.utrNumber.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [payments, upiSearch]);

  const totalPages = Math.max(Math.ceil(filteredTransactions.length / PAGE_SIZE), 1);
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = filteredTransactions.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const handleResetFilters = () => {
    setUpiSearch('');
    setStatusFilter('');
    setMinAmount('');
    setMaxAmount('');
    setFromDate('');
    setToDate('');
    setPage(0);
  };

  const handleExpire = async (txnRef: string) => {
    setExpiringTxnRef(txnRef);
    try {
      await onExpireTransaction(txnRef);
    } finally {
      setExpiringTxnRef(null);
    }
  };

  const hasActiveFilters = Boolean(upiSearch || statusFilter || minAmount || maxAmount || fromDate || toDate);

  return (
    <div className="space-y-6">
      {/* Ledger Mode & Filter Toolbar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setLedgerMode('transactions');
                  setPage(0);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  ledgerMode === 'transactions'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All QR Transactions ({transactions.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setLedgerMode('payments');
                  setPage(0);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  ledgerMode === 'payments'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Settled Payments ({payments.length})
              </button>
            </div>

            {ledgerMode === 'transactions' && (
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {STATUS_TABS.map((tab) => (
                  <button
                    key={tab.label}
                    type="button"
                    onClick={() => {
                      setStatusFilter(tab.value);
                      setPage(0);
                    }}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === tab.value
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="relative flex-1 lg:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={upiSearch}
                onChange={(e) => {
                  setUpiSearch(e.target.value);
                  setPage(0);
                }}
                placeholder="Search UPI ID, customer, UTR, ref..."
                className="w-full h-9 rounded-lg border border-slate-200 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {ledgerMode === 'transactions' && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
            <div>
              <label htmlFor="filter-min-amount" className="block text-xs font-medium text-slate-500">
                Min Amount (₹)
              </label>
              <input
                id="filter-min-amount"
                type="number"
                min="0"
                step="0.01"
                value={minAmount}
                onChange={(e) => {
                  setMinAmount(e.target.value);
                  setPage(0);
                }}
                placeholder="0.00"
                className="mt-1 w-full h-9 rounded-lg border border-slate-200 px-3 text-xs font-mono tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div>
              <label htmlFor="filter-max-amount" className="block text-xs font-medium text-slate-500">
                Max Amount (₹)
              </label>
              <input
                id="filter-max-amount"
                type="number"
                min="0"
                step="0.01"
                value={maxAmount}
                onChange={(e) => {
                  setMaxAmount(e.target.value);
                  setPage(0);
                }}
                placeholder="100000.00"
                className="mt-1 w-full h-9 rounded-lg border border-slate-200 px-3 text-xs font-mono tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div>
              <label htmlFor="filter-from-date" className="block text-xs font-medium text-slate-500">
                From Date
              </label>
              <input
                id="filter-from-date"
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(0);
                }}
                className="mt-1 w-full h-9 rounded-lg border border-slate-200 px-3 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div>
              <label htmlFor="filter-to-date" className="block text-xs font-medium text-slate-500">
                To Date
              </label>
              <input
                id="filter-to-date"
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(0);
                }}
                className="mt-1 w-full h-9 rounded-lg border border-slate-200 px-3 text-xs text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          </div>
        )}
      </section>

      {/* Database Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {ledgerMode === 'transactions' ? 'QR Transactions Collection' : 'Settled Payment Receipts Collection'}
            </h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {ledgerMode === 'transactions'
                ? `${filteredTransactions.length} matching QR transactions stored in Cloud Firestore`
                : `${filteredPayments.length} immutable customer payment receipts stored in Cloud Firestore`}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="px-6 py-3.5 flex items-center justify-between gap-4 animate-pulse">
                <div className="h-4 w-44 bg-slate-100 rounded" />
                <div className="h-4 w-36 bg-slate-100 rounded" />
                <div className="h-4 w-24 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : ledgerMode === 'payments' ? (
          filteredPayments.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-700">No customer payments recorded yet</p>
              <p className="mt-1 text-xs text-slate-500">
                When a customer scans a generated QR code and completes payment, the immutable receipt is stored here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pl-6 pr-3">UTR Number</th>
                    <th className="py-2.5 px-3">Transaction Ref</th>
                    <th className="py-2.5 px-3">Customer (Payer)</th>
                    <th className="py-2.5 px-3">Merchant (Payee)</th>
                    <th className="py-2.5 px-3 text-right">Amount Paid</th>
                    <th className="py-2.5 pl-3 pr-6 text-right">Settled At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredPayments.map((payment) => (
                    <tr key={payment.txnRef} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 pl-6 pr-3 font-mono text-xs font-semibold text-emerald-700 whitespace-nowrap">
                        {payment.utrNumber}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {payment.txnRef}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900 leading-tight">{payment.payerName}</div>
                        <div className="text-xs font-mono text-slate-500">{payment.payerUpiId}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900 leading-tight">{payment.payeeName}</div>
                        <div className="text-xs font-mono text-slate-500">{payment.merchantUpiId}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                        {formatInr(payment.amount)}
                      </td>
                      <td className="py-2.5 pl-3 pr-6 text-right text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatTimestamp(payment.paidAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : pageItems.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No transactions match these filters</p>
            <p className="mt-1 text-xs text-slate-500">
              Generate a payment QR code or adjust your filter criteria to inspect ledger entries.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pl-6 pr-3">Unique Ref</th>
                    <th className="py-2.5 px-3">Merchant &amp; UPI ID</th>
                    <th className="py-2.5 px-3">Customer Settlement</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Created</th>
                    <th className="py-2.5 pl-3 pr-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {pageItems.map((txn) => (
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
                            <div className="text-xs font-medium text-slate-900">
                              {txn.payerName} · <span className="font-mono text-slate-500">{txn.payerUpiId}</span>
                            </div>
                            <div className="text-xs font-mono text-emerald-700">UTR: {txn.utrNumber}</div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">{txn.note || '—'}</span>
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
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onRedisplayTransaction(txn)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5 text-slate-500" />
                            <span>View</span>
                          </button>

                          {txn.status === 'GENERATED' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onOpenCustomerPay(txn)}
                                className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Smartphone className="h-3.5 w-3.5" />
                                <span>Scan &amp; Pay</span>
                              </button>
                              <button
                                type="button"
                                disabled={expiringTxnRef === txn.txnRef}
                                onClick={() => handleExpire(txn.txnRef)}
                                title="Expire QR"
                                className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1 text-slate-500 hover:text-red-600 hover:border-red-200 cursor-pointer disabled:opacity-50"
                              >
                                <X className="h-3.5 w-3.5" />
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

            <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                Page {safePage + 1} of {totalPages} · {filteredTransactions.length} total
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(p - 1, 0))}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  disabled={safePage + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
