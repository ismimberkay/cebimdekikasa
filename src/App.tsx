import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarClock,
  CreditCard,
  LayoutDashboard,
  PiggyBank,
  Settings,
  Target,
} from 'lucide-react';
import { AppDataProvider, useAppData } from './app/AppDataContext';
import { useHashRouter } from './app/router';
import type { RouteId } from './app/router';
import type { Transaction } from './core/types';
import { AccountsPage } from './features/accounts/AccountsPage';
import { AnalysisPage } from './features/analysis/AnalysisPage';
import { BudgetsPage } from './features/budgets/BudgetsPage';
import { CalendarPage } from './features/calendar/CalendarPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { GuidePage } from './features/guide/GuidePage';
import { OnboardingModal } from './features/onboarding/OnboardingModal';
import { RecurringPage } from './features/recurring/RecurringPage';
import { SavingsPage } from './features/savings/SavingsPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { ProductTourModal } from './features/tour/ProductTourModal';
import { TransactionModal } from './features/transactions/TransactionModal';
import { TransactionsPage } from './features/transactions/TransactionsPage';
import { AppShell, Button, Card, ToastProvider } from './ui';
import type { BackupBadgeInfo, NavItem } from './ui';

const NAV_ITEMS: ReadonlyArray<NavItem> = [
  { id: 'dashboard', label: 'Özet', icon: <LayoutDashboard size={18} /> },
  { id: 'transactions', label: 'İşlemler', icon: <ArrowLeftRight size={18} /> },
  {
    id: 'accounts',
    label: 'Hesaplar & Kartlar',
    shortLabel: 'Hesaplar',
    ariaLabel: 'Hesaplar',
    icon: <CreditCard size={18} />,
  },
  { id: 'budgets', label: 'Bütçeler', icon: <Target size={18} />, mobileVisible: false },
  { id: 'recurring', label: 'Düzenli', icon: <CalendarClock size={18} />, mobileVisible: false },
  { id: 'savings', label: 'Birikimler', icon: <PiggyBank size={18} />, mobileVisible: false },
  { id: 'analysis', label: 'Analiz', icon: <BarChart3 size={18} />, mobileVisible: false },
  { id: 'calendar', label: 'Takvim', icon: <Calendar size={18} />, mobileVisible: false },
  { id: 'settings', label: 'Ayarlar', icon: <Settings size={18} />, mobileVisible: false },
  { id: 'guide', label: 'Rehber & SSS', icon: <BookOpen size={18} />, mobileVisible: false },
];

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  return target.isContentEditable;
}

function AppContent() {
  const {
    settings,
    loading,
    error,
    retry,
    onboardingDone,
    updateAppSettings,
    dismissTour,
  } = useAppData();
  const { route, navigate } = useHashRouter();

  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(() => getSystemTheme());
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [defaultTxAccountId, setDefaultTxAccountId] = useState<string | undefined>(undefined);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourInitialStep, setTourInitialStep] = useState(0);
  const tourOriginRouteRef = useRef<RouteId | null>(null);
  const [pendingSearchFocus, setPendingSearchFocus] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const resolvedTheme: 'light' | 'dark' =
    settings.theme === 'system' ? systemTheme : settings.theme;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', handleChange);
    return () => {
      mq.removeEventListener('change', handleChange);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  useEffect(() => {
    document.documentElement.dataset.privacy = String(settings.privacy);
  }, [settings.privacy]);

  useEffect(() => {
    if (pendingSearchFocus && route === 'transactions') {
      searchInputRef.current?.focus();
      setPendingSearchFocus(false);
    }
  }, [pendingSearchFocus, route]);

  const showOnboarding = !loading && error === null && !onboardingDone && !txModalOpen;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (isEditableTarget(event.target)) {
        return;
      }
      if (txModalOpen || showOnboarding || tourOpen) {
        return;
      }
      if (event.key === 'n' || event.key === 'N') {
        event.preventDefault();
        setEditingTx(null);
        setDefaultTxAccountId(undefined);
        setTxModalOpen(true);
      } else if (event.key === '/') {
        event.preventDefault();
        if (route === 'transactions') {
          searchInputRef.current?.focus();
        } else {
          setPendingSearchFocus(true);
          navigate('transactions');
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [txModalOpen, showOnboarding, tourOpen, route, navigate]);

  const backupBadge = useMemo<BackupBadgeInfo>(() => {
    if (!settings.lastBackupAt) {
      return { label: 'Yedek Yok', tone: 'warning' };
    }
    const parsed = Date.parse(settings.lastBackupAt);
    if (!Number.isFinite(parsed) || Date.now() - parsed > 14 * MS_PER_DAY) {
      return { label: 'Yedek Eski', tone: 'warning' };
    }
    return { label: 'Yedek Güncel', tone: 'success' };
  }, [settings.lastBackupAt]);

  const openQuickAdd = () => {
    setEditingTx(null);
    setDefaultTxAccountId(undefined);
    setTxModalOpen(true);
  };

  const openQuickAddForCard = (cardAccountId: string) => {
    setEditingTx(null);
    setDefaultTxAccountId(cardAccountId);
    setTxModalOpen(true);
  };

  const openEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setDefaultTxAccountId(undefined);
    setTxModalOpen(true);
  };

  const openTour = (startStep = 0) => {
    tourOriginRouteRef.current = route;
    setTourInitialStep(startStep);
    setTourOpen(true);
  };

  const closeTour = () => {
    setTourOpen(false);
    void dismissTour();
    const origin = tourOriginRouteRef.current;
    tourOriginRouteRef.current = null;
    if (origin !== null) {
      navigate(origin);
    }
  };

  const handleToggleTheme = () => {
    const next = resolvedTheme === 'light' ? 'dark' : 'light';
    void updateAppSettings({ theme: next });
  };

  const handleTogglePrivacy = () => {
    void updateAppSettings({ privacy: !settings.privacy });
  };

  const renderPage = () => {
    switch (route) {
      case 'dashboard':
        return (
          <DashboardPage
            onNavigate={navigate}
            onQuickAdd={openQuickAdd}
            onEditTransaction={openEditTransaction}
            onStartTour={() => openTour(0)}
          />
        );
      case 'transactions':
        return (
          <TransactionsPage
            onQuickAdd={openQuickAdd}
            onEditTransaction={openEditTransaction}
            searchInputRef={searchInputRef}
          />
        );
      case 'accounts':
        return <AccountsPage onQuickAddForCard={openQuickAddForCard} />;
      case 'budgets':
        return <BudgetsPage />;
      case 'recurring':
        return <RecurringPage />;
      case 'savings':
        return <SavingsPage />;
      case 'analysis':
        return <AnalysisPage />;
      case 'calendar':
        return <CalendarPage />;
      case 'settings':
        return <SettingsPage onNavigate={navigate} onStartTour={openTour} />;
      case 'guide':
        return (
          <GuidePage
            onNavigate={navigate}
            onQuickAdd={openQuickAdd}
            onStartTour={openTour}
          />
        );
    }
  };

  return (
    <AppShell
      navItems={NAV_ITEMS}
      activeNavId={route}
      onSelectNav={(id) => navigate(id as RouteId)}
      onQuickAdd={openQuickAdd}
      theme={resolvedTheme}
      onToggleTheme={handleToggleTheme}
      privacy={settings.privacy}
      onTogglePrivacy={handleTogglePrivacy}
      backupBadge={backupBadge}
    >
      {error !== null ? (
        <Card title="Uygulama Başlatılamadı">
          <div className="ck-stack">
            <div className="ck-row">
              <AlertTriangle size={20} aria-hidden="true" />
              <strong>Yerel veritabanına erişilirken bir sorun oluştu.</strong>
            </div>
            <p className="ck-muted">{error}</p>
            <div className="ck-row">
              <Button variant="primary" size="sm" onClick={() => void retry()}>
                Yeniden Dene
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        renderPage()
      )}

      <OnboardingModal open={showOnboarding} />

      <ProductTourModal
        open={tourOpen}
        initialStep={tourInitialStep}
        onClose={closeTour}
        onComplete={closeTour}
        onNavigate={navigate}
      />

      <TransactionModal
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
          setDefaultTxAccountId(undefined);
        }}
        editingTransaction={editingTx}
        defaultAccountId={defaultTxAccountId}
      />
    </AppShell>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AppDataProvider>
        <AppContent />
      </AppDataProvider>
    </ToastProvider>
  );
}
