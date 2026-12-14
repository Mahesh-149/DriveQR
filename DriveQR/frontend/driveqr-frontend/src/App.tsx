import {useCallback, useEffect, useState} from 'react';
import {
  Blocks,
  Menu,
  Plus,
  QrCode,
  ReceiptText,
  Store,
  X,
} from 'lucide-react';
import {ArchitectureView} from './components/ArchitectureView';
import {MerchantsView} from './components/MerchantsView';
import {QrGeneratorView} from './components/QrGeneratorView';
import {TransactionsView} from './components/TransactionsView';
import {driveQrApi} from './lib/api';
import type {
  MerchantProfile,
  QrGenerateResponse,
  QrTransaction,
  QrTransactionStatus,
  TransactionSummary,
} from './types/driveqr';

type NavSection = 'generator' | 'transactions' | 'merchants' | 'architecture';

const NAV_ITEMS: {id: NavSection; label: string; icon: typeof QrCode}[] = [
  {id: 'generator', label: 'QR Generator', icon: QrCode},
  {id: 'transactions', label: 'Transactions', icon: ReceiptText},
  {id: 'merchants', label: 'Merchants', icon: Store},
  {id: 'architecture', label: 'Microservices', icon: Blocks},
];

const BREADCRUMB_TITLES: Record<NavSection, string> = {
  generator: 'QR Generator',
  transactions: 'Transactions',
  merchants: 'Merchants',
  architecture: 'Microservices Architecture',
};

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('generator');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [merchants, setMerchants] = useState<MerchantProfile[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<QrTransaction[]>([]);
  const [summary, setSummary] = useState<TransactionSummary | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);

  const [activeQr, setActiveQr] = useState<QrGenerateResponse | null>(null);
  const [selectedProfileForForm, setSelectedProfileForForm] = useState<MerchantProfile | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [focusTrigger, setFocusTrigger] = useState(0);

  const refreshOverview = useCallback(async () => {
    try {
      const [merchantList, txnPage, summaryData] = await Promise.all([
        driveQrApi.listMerchants(),
        driveQrApi.listTransactions({page: 0, size: 10}),
        driveQrApi.getTransactionSummary(),
      ]);
      setMerchants(merchantList);
      setRecentTransactions(txnPage.content);
      setSummary(summaryData);
    } finally {
      setLoadingInitial(false);
    }
  }, []);

  useEffect(() => {
    void refreshOverview();
  }, [refreshOverview]);

  const handleQrGenerated = (qr: QrGenerateResponse) => {
    setActiveQr(qr);
    setRefreshVersion((v) => v + 1);
    void refreshOverview();
  };

  const handleMerchantCreated = (merchant: MerchantProfile) => {
    setMerchants((prev) => [merchant, ...prev.filter((m) => m.id !== merchant.id)]);
  };

  const handleMerchantDeleted = (id: number) => {
    setMerchants((prev) => prev.filter((m) => m.id !== id));
    if (selectedProfileForForm?.id === id) {
      setSelectedProfileForForm(null);
    }
  };

  const handleToggleStatus = async (txnRef: string, nextStatus: QrTransactionStatus) => {
    await driveQrApi.updateTransactionStatus(txnRef, nextStatus);
    setRefreshVersion((v) => v + 1);
    await refreshOverview();
  };

  const handleRedisplayTransaction = (txn: QrTransaction) => {
    const imageUrl = driveQrApi.buildQrImageUrl({
      upiId: txn.upiId,
      payeeName: txn.payeeName,
      amount: txn.amount,
      note: txn.note,
      txnRef: txn.txnRef,
      size: 300,
    });
    setActiveQr({
      txnRef: txn.txnRef,
      upiId: txn.upiId,
      payeeName: txn.payeeName,
      amount: txn.amount,
      formattedAmount: txn.amount.toFixed(2),
      currency: txn.currency,
      note: txn.note ?? '',
      upiUri: txn.upiUri,
      size: 300,
      qrImageBase64: imageUrl,
      createdAt: txn.createdAt,
    });
    setActiveNav('generator');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleUseMerchant = (merchant: MerchantProfile) => {
    setSelectedProfileForForm({...merchant});
    setActiveNav('generator');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handlePrimaryHeaderAction = () => {
    if (activeNav === 'merchants') {
      const el = document.getElementById('merchant-payee-name');
      el?.focus();
      return;
    }
    setActiveNav('generator');
    setFocusTrigger((c) => c + 1);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      {/* Desktop Sidebar (248px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[248px] lg:shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <button
            type="button"
            onClick={() => setActiveNav('generator')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            DriveQR
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-slate-100 text-slate-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-5 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <p className="font-medium text-slate-700">NPCI UPI 2.0 Standard</p>
          <p>Exact-amount dynamic payment links routed via Spring Cloud Gateway.</p>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 max-w-[80vw] bg-white border-r border-slate-200 flex flex-col h-full">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="text-lg font-bold tracking-tight text-slate-900">DriveQR</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap ${
                      active ? 'bg-slate-100 text-slate-900' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on Left, Single Primary Action on Right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-semibold text-slate-900 lg:hidden whitespace-nowrap">DriveQR</span>
              <span className="text-slate-300 lg:hidden" aria-hidden="true">/</span>
              <span className="hidden lg:inline text-slate-500 whitespace-nowrap">DriveQR</span>
              <span className="hidden lg:inline text-slate-300" aria-hidden="true">/</span>
              <h1 className="font-semibold text-slate-900 truncate">{BREADCRUMB_TITLES[activeNav]}</h1>
            </div>
          </div>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handlePrimaryHeaderAction}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{activeNav === 'merchants' ? 'New Profile' : 'New Payment QR'}</span>
            </button>
          </div>
        </header>

        {/* Active Workspace Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1360px] w-full mx-auto">
          {activeNav === 'generator' && (
            <QrGeneratorView
              merchants={merchants}
              recentTransactions={recentTransactions}
              summary={summary}
              selectedProfileForForm={selectedProfileForForm}
              activeQr={activeQr}
              loadingData={loadingInitial}
              onQrGenerated={handleQrGenerated}
              onMerchantCreated={handleMerchantCreated}
              onToggleStatus={handleToggleStatus}
              onRedisplayTransaction={handleRedisplayTransaction}
              onViewAllTransactions={() => setActiveNav('transactions')}
              focusTrigger={focusTrigger}
            />
          )}

          {activeNav === 'transactions' && (
            <TransactionsView
              refreshVersion={refreshVersion}
              onToggleStatus={handleToggleStatus}
              onRedisplayTransaction={handleRedisplayTransaction}
            />
          )}

          {activeNav === 'merchants' && (
            <MerchantsView
              merchants={merchants}
              loading={loadingInitial}
              onMerchantCreated={handleMerchantCreated}
              onMerchantDeleted={handleMerchantDeleted}
              onUseMerchant={handleUseMerchant}
            />
          )}

          {activeNav === 'architecture' && <ArchitectureView />}
        </main>
      </div>
    </div>
  );
}
