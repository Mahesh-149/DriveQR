import {useState, type FormEvent} from 'react';
import {ArrowUpRight, Plus, Trash2} from 'lucide-react';
import {ApiError, driveQrApi, formatTimestamp, isValidUpiId} from '../lib/api';
import type {MerchantProfile} from '../types/driveqr';

interface MerchantsViewProps {
  merchants: MerchantProfile[];
  loading: boolean;
  onMerchantCreated: (merchant: MerchantProfile) => void;
  onMerchantDeleted: (id: number) => void;
  onUseMerchant: (merchant: MerchantProfile) => void;
}

export function MerchantsView({
  merchants,
  loading,
  onMerchantCreated,
  onMerchantDeleted,
  onUseMerchant,
}: MerchantsViewProps) {
  const [payeeName, setPayeeName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [defaultNote, setDefaultNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    const trimmedPayee = payeeName.trim();
    const trimmedUpi = upiId.trim().toLowerCase();

    const errors: Record<string, string> = {};
    if (trimmedPayee.length < 2) {
      errors.payeeName = 'Payee name must be at least 2 characters.';
    }
    if (!isValidUpiId(trimmedUpi)) {
      errors.upiId = 'Enter a valid UPI ID matching ^[a-zA-Z0-9.\\-_]{2,256}@[a-zA-Z]{2,64}$.';
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      const created = await driveQrApi.createMerchant({
        payeeName: trimmedPayee,
        upiId: trimmedUpi,
        defaultNote: defaultNote.trim() || undefined,
      });
      onMerchantCreated(created);
      setPayeeName('');
      setUpiId('');
      setDefaultNote('');
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setErrorMessage('Could not save merchant profile.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    setErrorMessage(null);
    try {
      await driveQrApi.deleteMerchant(id);
      onMerchantDeleted(id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to delete merchant profile.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 items-start gap-6">
      {/* Add Merchant Form */}
      <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-900">Register UPI Profile</h2>
        <p className="mt-1 text-xs text-slate-500">
          Store verified merchant VPAs in merchant-service for instant reuse across terminals.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <div>
            <label htmlFor="merchant-payee-name" className="block text-xs font-medium text-slate-700">
              Merchant / Payee Name
            </label>
            <input
              id="merchant-payee-name"
              type="text"
              value={payeeName}
              onChange={(e) => {
                setPayeeName(e.target.value);
                setFieldErrors((p) => ({...p, payeeName: ''}));
              }}
              placeholder="Apex Mobility Service"
              className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
            {fieldErrors.payeeName && <p className="mt-1 text-xs text-red-600">{fieldErrors.payeeName}</p>}
          </div>

          <div>
            <label htmlFor="merchant-upi-id" className="block text-xs font-medium text-slate-700">
              UPI ID (VPA)
            </label>
            <input
              id="merchant-upi-id"
              type="text"
              value={upiId}
              onChange={(e) => {
                setUpiId(e.target.value);
                setFieldErrors((p) => ({...p, upiId: ''}));
              }}
              placeholder="apex.mobility@okaxis"
              className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
            {fieldErrors.upiId && <p className="mt-1 text-xs text-red-600">{fieldErrors.upiId}</p>}
          </div>

          <div>
            <label htmlFor="merchant-default-note" className="block text-xs font-medium text-slate-700">
              Default Business Note (Optional)
            </label>
            <input
              id="merchant-default-note"
              type="text"
              maxLength={160}
              value={defaultNote}
              onChange={(e) => setDefaultNote(e.target.value)}
              placeholder="Counter Checkout"
              className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          {errorMessage && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {errorMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{submitting ? 'Saving Profile...' : 'Save UPI Profile'}</span>
          </button>
        </form>
      </section>

      {/* Saved Merchants List */}
      <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Saved UPI Profiles</h2>
            <p className="text-xs text-slate-500 tabular-nums">{merchants.length} active profiles</p>
          </div>
        </div>

        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3].map((i) => (
              <div key={i} className="px-6 py-4 flex items-center justify-between animate-pulse">
                <div className="h-4 w-44 bg-slate-100 rounded" />
                <div className="h-4 w-24 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : merchants.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No merchant profiles saved yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Add a merchant VPA on the left to pre-fill QR generation requests in one click.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {merchants.map((merchant) => (
              <div
                key={merchant.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{merchant.payeeName}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono text-slate-700">{merchant.upiId}</span>
                    {merchant.defaultNote && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-xs">{merchant.defaultNote}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Added {formatTimestamp(merchant.createdAt)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUseMerchant(merchant)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                  >
                    <span>Use in Generator</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === merchant.id}
                    onClick={() => handleDelete(merchant.id)}
                    aria-label={`Delete ${merchant.payeeName}`}
                    className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-red-600 hover:border-red-200 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
