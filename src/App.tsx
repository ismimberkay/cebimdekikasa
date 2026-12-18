import { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  CreditCard,
  Inbox,
  LayoutDashboard,
  PiggyBank,
  Settings,
  Wallet,
} from 'lucide-react';
import { formatTRY } from './core/money';
import type { Money } from './core/types';
import {
  AppShell,
  Badge,
  Button,
  Card,
  DateInput,
  EmptyState,
  Input,
  Modal,
  MoneyInput,
  ProgressBar,
  Select,
  StatCard,
  Tabs,
  ToastProvider,
  useToast,
} from './ui';
import type { NavItem } from './ui';

const NAV_ITEMS: ReadonlyArray<NavItem> = [
  { id: 'dashboard', label: 'Özet', icon: <LayoutDashboard size={18} /> },
  { id: 'transactions', label: 'İşlemler', icon: <ArrowLeftRight size={18} /> },
  { id: 'cards', label: 'Kartlar', icon: <CreditCard size={18} /> },
  { id: 'savings', label: 'Birikim', icon: <PiggyBank size={18} /> },
  {
    id: 'recurring',
    label: 'Planlar',
    icon: <CalendarClock size={18} />,
    mobileVisible: false,
  },
  {
    id: 'settings',
    label: 'Ayarlar',
    icon: <Settings size={18} />,
    mobileVisible: false,
  },
];

const PERIOD_TABS = [
  { id: 'month', label: 'Bu Ay' },
  { id: 'quarter', label: '3 Ay', badge: 3 },
  { id: 'year', label: 'Yıllık' },
];

const CATEGORY_OPTIONS = [
  { value: 'market', label: 'Market' },
  { value: 'faturalar', label: 'Faturalar' },
  { value: 'ulasim', label: 'Ulaşım' },
  { value: 'saglik', label: 'Sağlık' },
];

function AppContent() {
  const { showToast } = useToast();
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [privacy, setPrivacy] = useState(false);
  const [activeNavId, setActiveNavId] = useState('dashboard');
  const [activeTab, setActiveTab] = useState('month');
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const [amount, setAmount] = useState<Money | null>(150000);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('market');
  const [date, setDate] = useState('2026-04-15');
  const [formError, setFormError] = useState<string | undefined>(undefined);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.privacy = String(privacy);
  }, [privacy]);

  const handleQuickAddSubmit = () => {
    if (amount === null || amount <= 0) {
      setFormError('Lütfen geçerli bir tutar girin.');
      return;
    }
    setFormError(undefined);
    const savedAmount = amount;
    setQuickAddOpen(false);
    showToast({
      message: `${formatTRY(savedAmount)} işlem kaydedildi.`,
      tone: 'success',
      action: {
        label: 'Geri Al',
        onClick: () => {
          showToast({
            message: 'İşlem geri alındı.',
            tone: 'neutral',
          });
        },
      },
    });
  };

  return (
    <AppShell
      navItems={NAV_ITEMS}
      activeNavId={activeNavId}
      onSelectNav={setActiveNavId}
      onQuickAdd={() => setQuickAddOpen(true)}
      theme={theme}
      onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
      privacy={privacy}
      onTogglePrivacy={() => setPrivacy((prev) => !prev)}
      backupBadge={{ label: 'Yedek Güncel', tone: 'success' }}
    >
      <div className="ck-stack">
        <div className="ck-page-header">
          <div>
            <h1 className="ck-page-title">Genel Bakış</h1>
            <p className="ck-page-subtitle">Sakin fintech tasarım sistemi ve bileşen vitrini</p>
          </div>
          <Tabs items={PERIOD_TABS} activeId={activeTab} onChange={setActiveTab} />
        </div>

        <div className="ck-grid-stats">
          <StatCard
            title="Net Varlık"
            value={formatTRY(12845000)}
            subtitle="Tüm hesaplar toplamı"
            tone="brand"
            icon={<Wallet size={18} />}
            privateValue
          />
          <StatCard
            title="Bu Ay Gelir"
            value={formatTRY(4500000)}
            subtitle="2 düzenli gelir"
            tone="success"
            icon={<ArrowDownLeft size={18} />}
            privateValue
          />
          <StatCard
            title="Bu Ay Gider"
            value={formatTRY(1875050)}
            subtitle="Bütçenin %62'si"
            tone="danger"
            icon={<ArrowUpRight size={18} />}
            privateValue
          />
          <StatCard
            title="Yaklaşan Ödemeler"
            value={formatTRY(420000)}
            subtitle="Önümüzdeki 7 gün"
            tone="warning"
            icon={<CalendarClock size={18} />}
            privateValue
          />
        </div>

        <div className="ck-grid-2">
          <Card title="Kategori Bütçeleri" action={<Badge tone="brand">Nisan</Badge>}>
            <div className="ck-stack">
              <ProgressBar label="Market" value={240000} max={400000} />
              <ProgressBar label="Faturalar" value={170000} max={200000} />
              <ProgressBar label="Dışarıda Yemek" value={230000} max={200000} />
            </div>
          </Card>

          <Card title="Son İşlemler">
            <EmptyState
              icon={<Inbox size={22} />}
              title="Henüz işlem yok"
              description="İlk gelir veya gider kaydınızı ekleyerek bütçenizi takip etmeye başlayın."
              action={{
                label: 'İşlem Ekle',
                onClick: () => setQuickAddOpen(true),
              }}
            />
          </Card>
        </div>
      </div>

      <Modal
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        title="Hızlı İşlem Ekle"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setQuickAddOpen(false)}>
              Vazgeç
            </Button>
            <Button variant="primary" onClick={handleQuickAddSubmit}>
              Kaydet
            </Button>
          </>
        }
      >
        <div className="ck-stack">
          <MoneyInput
            label="Tutar"
            value={amount}
            onChange={setAmount}
            error={formError}
            hint="Örn. 1.500 veya 12,50"
            required
          />
          <Input
            label="Açıklama"
            placeholder="Örn. Haftalık market alışverişi"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Select
            label="Kategori"
            options={CATEGORY_OPTIONS}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
          <DateInput
            label="Tarih"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </Modal>
    </AppShell>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
}
