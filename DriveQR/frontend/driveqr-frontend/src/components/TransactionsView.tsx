import {useCallback, useEffect, useState} from 'react';
import {Check, ChevronLeft, ChevronRight, Eye, RotateCcw, Search, X} from 'lucide-react';
import {driveQrApi, formatInr, formatTimestamp} from '../lib/api';
import type {QrTransaction, QrTransactionStatus, TransactionPage} from '../types/driveqr';
import {StatusLabel} from './QrGeneratorView';

interface TransactionsViewProps {
  refreshVersion: number;
  onToggleStatus: (txnRef: string, status: QrTransactionStatus) => Promise<void>;
  onRedisplayTransaction: (txn: QrTransaction) => void;
}

const STATUS_TABS: {label: string; value: QrTransactionStatus | ''}[] = [
  {label: 'All', value: ''},
  {label: 'Generated', value: 'GENERATED'},
  {label: 'Marked Paid', value: 'MARKED_PAID'},
  {label: 'Expired', value: 'EXPIRED'},
];

export function TransactionsView({
  refreshVersion,
  onToggleStatus,
  onRedisplayTransaction,
}: TransactionsViewProps) {
  const [upiSearch, setUpiSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<QrTransactionStatus | ''>('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(0);

  const [data, setData] = useState<TransactionPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingTxnRef, setUpdatingTxnRef] = useState<string | null>(null);

  const fetchLedger = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await driveQrApi.listTransactions({
        upiId: upiSearch,
        minAmount,
        maxAmount,
        status: statusFilter,
        fromDate,
        toDate,
        page,
        size: 12,
      });
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load transaction ledger.');
    } finally {
      setLoading(false);
    }
  }, [upiSearch, minAmount, maxAmount, statusFilter, fromDate, toDate, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchLedger();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [fetchLedger, refreshVersion]);

  const handleResetFilters = () => {
    setUpiSearch('');
    setStatusFilter('');
    setMinAmount('');
    setMaxAmount('');
    setFromDate('');
    setToDate('');
    setPage(0);
  };

  const handleUpdate = async (txnRef: string, nextStatus: QrTransactionStatus) => {
    setUpdatingTxnRef(txnRef);
    try {
      await onToggleStatus(txnRef, nextStatus);
      await fetchLedger();
    } finally {
      setUpdatingTxnRef(null);
    }
  };

  const hasActiveFilters = Boolean(upiSearch || statusFilter || minAmount || maxAmount || fromDate || toDate);

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.label}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(0);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.value
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <div className="relative flex-1 md:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={upiSearch}
                onChange={(e) => {
                  setUpiSearch(e.target.value);
                  setPage(0);
                }}
                placeholder="Filter by UPI ID, payee, or ref..."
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
      </section>

      {/* Paginated Ledger Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">QR Transaction Ledger</h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {data ? `${data.totalElements} matching records` : 'Loading records...'}
            </p>
          </div>
        </div>

        {error && (
          <div className="m-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="px-6 py-3.5 flex items-center justify-between gap-4 animate-pulse">
                <div className="h-4 w-44 bg-slate-100 rounded" />
                <div className="h-4 w-36 bg-slate-100 rounded" />
                <div className="h-4 w-24 bg-slate-100 rounded" />
                <div className="h-4 w-24 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : !data || data.content.length === 0 ? (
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
                    <th className="py-2.5 pl-6 pr-3">Reference</th>
                    <th className="py-2.5 px-3">Payee &amp; UPI ID</th>
                    <th className="py-2.5 px-3">Note</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Created</th>
                    <th className="py-2.5 pl-3 pr-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.content.map((txn) => (
                    <tr key={txn.txnRef} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 pl-6 pr-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {txn.txnRef}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900 leading-tight">{txn.payeeName}</div>
                        <div className="text-xs font-mono text-slate-500">{txn.upiId}</div>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-500 max-w-[180px] truncate" title={txn.note ?? ''}>
                        {txn.note || '—'}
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
                            <span>QR</span>
                          </button>

                          {txn.status !== 'MARKED_PAID' ? (
                            <button
                              type="button"
                              disabled={updatingTxnRef === txn.txnRef}
                              onClick={() => handleUpdate(txn.txnRef, 'MARKED_PAID')}
                              className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Mark Paid</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={updatingTxnRef === txn.txnRef}
                              onClick={() => handleUpdate(txn.txnRef, 'GENERATED')}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                            >
                              <span>Reopen</span>
                            </button>
                          )}

                          {txn.status === 'GENERATED' && (
                            <button
                              type="button"
                              disabled={updatingTxnRef === txn.txnRef}
                              onClick={() => handleUpdate(txn.txnRef, 'EXPIRED')}
                              title="Mark as Expired"
                              className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1 text-slate-500 hover:text-red-600 hover:border-red-200 cursor-pointer disabled:opacity-50"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                Page {data.number + 1} of {data.totalPages} · {data.totalElements} total
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={data.first}
                  onClick={() => setPage((p) => Math.max(p - 1, 0))}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  disabled={data.last}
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
