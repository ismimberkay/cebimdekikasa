import { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { getTodayISO, useAppData } from '../../app/AppDataContext';
import { addMonthsClamped, formatISODate, getYearMonth, isValidISODate, parseISODate } from '../../core/dates';
import { isValidCardExpiry, maskCardExpiry, maskDigits } from '../../core/formatMasks';
import { formatTRY } from '../../core/money';
import type { Account, AccountType, CreditCardTheme, Money, YearMonth } from '../../core/types';
import { db } from '../../data/db';
import {
  archiveAccount,
  createAccount,
  createTransaction,
  unarchiveAccount,
  updateAccount,
} from '../../data/repositories';
import { calculateAccountBalance } from '../../domain/ledger';
import { getCardStatement } from '../../domain/statement';
import {
  Badge,
  Button,
  Card,
  DateInput,
  EmptyState,
  Input,
  Modal,
  MoneyInput,
  Select,
  useToast,
} from '../../ui';
import { CreditCardVisual } from './CreditCardVisual';

export interface AccountsPageProps {
  onQuickAddForCard?: (accountId: string) => void;
}

const CARD_THEME_OPTIONS: ReadonlyArray<{ value: CreditCardTheme; label: string }> = [
  { value: 'navy', label: 'Lacivert' },
  { value: 'slate', label: 'Antrasit' },
  { value: 'emerald', label: 'Zümrüt' },
  { value: 'crimson', label: 'Bordo' },
  { value: 'violet', label: 'Mor' },
];

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: 'Nakit',
  bank: 'Banka',
  credit: 'Kredi Kartı',
  investment: 'Yatırım',
};

const ACCOUNT_TYPE_OPTIONS = [
  { value: 'cash', label: 'Nakit' },
  { value: 'bank', label: 'Banka' },
  { value: 'credit', label: 'Kredi Kartı' },
  { value: 'investment', label: 'Yatırım' },
];

const MONTH_NAMES_TR = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

function formatYearMonthTR(ym: YearMonth): string {
  const [y, m] = ym.split('-');
  const monthIdx = Number(m) - 1;
  return `${MONTH_NAMES_TR[monthIdx] ?? m} ${y}`;
}

function shiftYearMonth(ym: YearMonth, delta: number): YearMonth {
  const [y, m] = ym.split('-').map(Number);
  const iso = formatISODate(y ?? 2026, m ?? 1, 1);
  return getYearMonth(addMonthsClamped(iso, delta));
}

interface AccountFormErrors {
  name?: string;
  limit?: string;
  cutoffDay?: string;
  dueOffsetDays?: string;
  last4?: string;
  expiry?: string;
}

interface PayDebtErrors {
  sourceAccountId?: string;
  amount?: string;
  date?: string;
}

export function AccountsPage({ onQuickAddForCard }: AccountsPageProps = {}) {
  const { accounts, activeAccounts, transactions, refresh } = useAppData();
  const { showToast } = useToast();

  const [showArchived, setShowArchived] = useState(false);
  const [statementYM, setStatementYM] = useState<YearMonth>(() => getYearMonth(getTodayISO()));
  const [selectedCardId, setSelectedCardId] = useState<string>('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [openingBalance, setOpeningBalance] = useState<Money | null>(0);
  const [creditLimit, setCreditLimit] = useState<Money | null>(null);
  const [cutoffDay, setCutoffDay] = useState('1');
  const [dueOffsetDays, setDueOffsetDays] = useState('10');
  const [brand, setBrand] = useState('');
  const [last4, setLast4] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cardTheme, setCardTheme] = useState<CreditCardTheme>('navy');
  const [formErrors, setFormErrors] = useState<AccountFormErrors>({});

  const [payDebtCard, setPayDebtCard] = useState<Account | null>(null);
  const [paySourceId, setPaySourceId] = useState('');
  const [payAmount, setPayAmount] = useState<Money | null>(null);
  const [payDate, setPayDate] = useState(() => getTodayISO());
  const [payErrors, setPayErrors] = useState<PayDebtErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const visibleAccounts = useMemo(
    () => (showArchived ? accounts : activeAccounts),
    [accounts, activeAccounts, showArchived],
  );

  const creditCards = useMemo(
    () => accounts.filter((a) => a.type === 'credit' && !a.archived && a.credit !== undefined),
    [accounts],
  );

  const activeCard = useMemo(() => {
    if (creditCards.length === 0) {
      return null;
    }
    return creditCards.find((c) => c.id === selectedCardId) ?? creditCards[0] ?? null;
  }, [creditCards, selectedCardId]);

  const cardStatement = useMemo(() => {
    if (!activeCard) {
      return null;
    }
    return getCardStatement(activeCard, transactions, statementYM);
  }, [activeCard, transactions, statementYM]);

  const nonCreditActiveAccounts = useMemo(
    () => activeAccounts.filter((a) => a.type !== 'credit'),
    [activeAccounts],
  );

  const openCreateModal = (initialType: AccountType = 'bank') => {
    setEditingAccount(null);
    setName('');
    setType(initialType);
    setOpeningBalance(0);
    setCreditLimit(null);
    setCutoffDay('1');
    setDueOffsetDays('10');
    setBrand('');
    setLast4('');
    setExpiry('');
    setCardTheme('navy');
    setFormErrors({});
    setFormOpen(true);
  };

  const openEditModal = (acc: Account) => {
    setEditingAccount(acc);
    setName(acc.name);
    setType(acc.type);
    setOpeningBalance(acc.openingBalance);
    setCreditLimit(acc.credit?.limit ?? null);
    setCutoffDay(String(acc.credit?.cutoffDay ?? 1));
    setDueOffsetDays(String(acc.credit?.dueOffsetDays ?? 10));
    setBrand(acc.credit?.brand ?? '');
    setLast4(acc.credit?.last4 ? maskDigits(acc.credit.last4, 4) : '');
    setExpiry(acc.credit?.expiry ? maskCardExpiry(acc.credit.expiry) : '');
    setCardTheme(acc.credit?.theme ?? 'navy');
    setFormErrors({});
    setFormOpen(true);
  };

  const handleSaveAccount = async () => {
    const errs: AccountFormErrors = {};
    const trimmedName = name.trim();
    if (trimmedName.length === 0) {
      errs.name = 'Hesap adı zorunludur.';
    } else {
      const normalized = trimmedName.toLocaleLowerCase('tr-TR');
      const dup = accounts.some(
        (a) =>
          a.id !== editingAccount?.id &&
          a.name.trim().toLocaleLowerCase('tr-TR') === normalized,
      );
      if (dup) {
        errs.name = 'Bu isimde bir hesap zaten mevcut.';
      }
    }

    const parsedCutoff = Number.parseInt(cutoffDay, 10);
    const parsedDue = Number.parseInt(dueOffsetDays, 10);
    const trimmedLast4 = last4.trim();
    const trimmedExpiry = expiry.trim();

    if (type === 'credit') {
      if (creditLimit === null || creditLimit < 0) {
        errs.limit = 'Geçerli bir kart limiti girin.';
      }
      if (!Number.isInteger(parsedCutoff) || parsedCutoff < 1 || parsedCutoff > 31) {
        errs.cutoffDay = 'Kesim günü 1 ile 31 arasında olmalıdır.';
      }
      if (!Number.isInteger(parsedDue) || parsedDue < 1 || parsedDue > 30) {
        errs.dueOffsetDays = 'Son ödeme gün farkı 1 ile 30 arasında olmalıdır.';
      }
      if (trimmedLast4.length > 0 && !/^\d{4}$/.test(trimmedLast4)) {
        errs.last4 = 'Son 4 hane tam 4 rakam olmalıdır.';
      }
      if (trimmedExpiry.length > 0 && !isValidCardExpiry(trimmedExpiry)) {
        errs.expiry = 'Son kullanma AA/YY biçiminde ve geçerli ay (01–12) olmalıdır.';
      }
    }

    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setSubmitting(true);
    try {
      const creditConfig =
        type === 'credit'
          ? {
              limit: creditLimit ?? 0,
              cutoffDay: parsedCutoff,
              dueOffsetDays: parsedDue,
              ...(brand.trim().length > 0 ? { brand: brand.trim() } : {}),
              ...(trimmedLast4.length > 0 ? { last4: trimmedLast4 } : {}),
              ...(trimmedExpiry.length > 0 ? { expiry: trimmedExpiry } : {}),
              theme: cardTheme,
            }
          : undefined;

      if (editingAccount) {
        await updateAccount(db, editingAccount.id, {
          name: trimmedName,
          type,
          openingBalance: openingBalance ?? 0,
          credit: creditConfig,
        });
        showToast({ message: 'Hesap güncellendi.', tone: 'success' });
      } else {
        await createAccount(db, {
          name: trimmedName,
          type,
          openingBalance: openingBalance ?? 0,
          ...(creditConfig ? { credit: creditConfig } : {}),
        });
        showToast({ message: 'Yeni hesap oluşturuldu.', tone: 'success' });
      }
      await refresh();
      setFormOpen(false);
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Hesap kaydedilemedi.',
        tone: 'danger',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchiveToggle = async (acc: Account) => {
    if (acc.archived) {
      await unarchiveAccount(db, acc.id);
      await refresh();
      showToast({ message: `${acc.name} arşivden çıkarıldı.`, tone: 'success' });
      return;
    }
    await archiveAccount(db, acc.id);
    await refresh();
    showToast({
      message: `${acc.name} arşivlendi.`,
      tone: 'neutral',
      durationMs: 5000,
      action: {
        label: 'Geri Al',
        onClick: () => {
          void (async () => {
            await unarchiveAccount(db, acc.id);
            await refresh();
            showToast({ message: `${acc.name} geri yüklendi.`, tone: 'success' });
          })();
        },
      },
    });
  };

  const openPayDebtModal = (card: Account, suggestedAmount: Money) => {
    setPayDebtCard(card);
    setPaySourceId(nonCreditActiveAccounts[0]?.id ?? '');
    setPayAmount(suggestedAmount > 0 ? suggestedAmount : null);
    setPayDate(getTodayISO());
    setPayErrors({});
  };

  const handlePayDebtSubmit = async () => {
    if (!payDebtCard) {
      return;
    }
    const errs: PayDebtErrors = {};
    if (!paySourceId) {
      errs.sourceAccountId = 'Ödeme yapılacak kaynak hesabı seçin.';
    }
    if (payAmount === null || payAmount <= 0) {
      errs.amount = 'Geçerli bir ödeme tutarı girin.';
    }
    if (!isValidISODate(payDate)) {
      errs.date = 'Geçerli bir tarih girin.';
    }
    if (Object.keys(errs).length > 0) {
      setPayErrors(errs);
      return;
    }

    setSubmitting(true);
    try {
      await createTransaction(db, {
        type: 'transfer',
        amount: payAmount as Money,
        date: payDate,
        accountId: paySourceId,
        toAccountId: payDebtCard.id,
        payee: `${payDebtCard.name} Borç Ödemesi`,
      });
      await refresh();
      setPayDebtCard(null);
      showToast({
        message: `${payDebtCard.name} için ${formatTRY(payAmount as Money)} borç ödemesi kaydedildi.`,
        tone: 'success',
      });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Borç ödemesi kaydedilemedi.',
        tone: 'danger',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const renderAccountIcon = (accountType: AccountType) => {
    if (accountType === 'credit') {
      return <CreditCard size={18} aria-hidden="true" />;
    }
    if (accountType === 'bank') {
      return <Landmark size={18} aria-hidden="true" />;
    }
    if (accountType === 'investment') {
      return <TrendingUp size={18} aria-hidden="true" />;
    }
    return <Wallet size={18} aria-hidden="true" />;
  };

  const archivedCount = accounts.filter((a) => a.archived).length;

  return (
    <div className="ck-stack">
      <div className="ck-page-header">
        <div>
          <h1 className="ck-page-title">Hesaplar ve Kartlar</h1>
          <p className="ck-page-subtitle">Nakit, banka, yatırım hesapları ve kredi kartı ekstreleri</p>
        </div>
        <div className="ck-row">
          {archivedCount > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowArchived((prev) => !prev)}
            >
              {showArchived ? 'Arşivi Gizle' : `Arşiv (${archivedCount})`}
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => openCreateModal('credit')}>
            <Plus size={16} aria-hidden="true" />
            <span>Kredi Kartı Ekle</span>
          </Button>
          <Button variant="primary" size="sm" onClick={() => openCreateModal('bank')}>
            <Plus size={16} aria-hidden="true" />
            <span>Yeni Hesap</span>
          </Button>
        </div>
      </div>

      {visibleAccounts.length > 0 ? (
        <div className="ck-card-grid ck-card-grid--3">
          {visibleAccounts.map((acc) => {
            const balance = calculateAccountBalance(acc, transactions);
            const isCredit = acc.type === 'credit';
            const debt = isCredit ? Math.max(0, -balance) : 0;
            return (
              <Card
                key={acc.id}
                title={acc.name}
                action={
                  <div className="ck-row">
                    <Badge tone={acc.archived ? 'neutral' : 'brand'}>
                      {renderAccountIcon(acc.type)}
                      <span>{ACCOUNT_TYPE_LABELS[acc.type]}</span>
                    </Badge>
                  </div>
                }
              >
                <div className="ck-stack">
                  <div>
                    <div className="ck-muted">{isCredit ? 'Güncel Borç' : 'Güncel Bakiye'}</div>
                    <div
                      className={`ck-amount ${isCredit && debt > 0 ? 'ck-amount--expense' : 'ck-amount--neutral'} num privacy-blur`}
                      style={{ fontSize: 'var(--fs-xl)' }}
                    >
                      {formatTRY(isCredit ? debt : balance)}
                    </div>
                  </div>

                  {acc.credit && (
                    <div className="ck-kv-grid">
                      <div className="ck-kv">
                        <span className="ck-kv__label">Limit</span>
                        <span className="ck-kv__value num privacy-blur">
                          {formatTRY(acc.credit.limit)}
                        </span>
                      </div>
                      <div className="ck-kv">
                        <span className="ck-kv__label">Kesim / Vade</span>
                        <span className="ck-kv__value num">
                          Her ayın {acc.credit.cutoffDay}. (+{acc.credit.dueOffsetDays}g)
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="ck-row">
                    <Button variant="secondary" size="sm" onClick={() => openEditModal(acc)}>
                      <Pencil size={14} aria-hidden="true" />
                      <span>Düzenle</span>
                    </Button>
                    {isCredit && !acc.archived && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => openPayDebtModal(acc, debt)}
                      >
                        Borç Öde
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleArchiveToggle(acc)}
                    >
                      {acc.archived ? (
                        <>
                          <ArchiveRestore size={14} aria-hidden="true" />
                          <span>Geri Al</span>
                        </>
                      ) : (
                        <>
                          <Archive size={14} aria-hidden="true" />
                          <span>Arşivle</span>
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={<Wallet size={22} />}
            title="Aktif hesap bulunamadı"
            description="Nakit, banka veya kredi kartı ekleyerek bakiyelerinizi takip edin."
            action={{ label: 'Yeni Hesap Ekle', onClick: () => openCreateModal('bank') }}
          />
        </Card>
      )}

      {creditCards.length > 0 && activeCard && cardStatement && (
        <Card
          title="Kredi Kartı Ekstresi"
          action={
            <div className="ck-row">
              {creditCards.length > 1 && (
                <Select
                  label="Kart"
                  options={creditCards.map((c) => ({ value: c.id, label: c.name }))}
                  value={activeCard.id}
                  onChange={(e) => setSelectedCardId(e.target.value)}
                />
              )}
              <div className="ck-month-picker">
                <button
                  type="button"
                  className="ck-icon-btn"
                  aria-label="Önceki ay"
                  onClick={() => setStatementYM((prev) => shiftYearMonth(prev, -1))}
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <span className="ck-month-picker__label">{formatYearMonthTR(statementYM)}</span>
                <button
                  type="button"
                  className="ck-icon-btn"
                  aria-label="Sonraki ay"
                  onClick={() => setStatementYM((prev) => shiftYearMonth(prev, 1))}
                >
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>
            </div>
          }
        >
          <div className="ck-cc-statement-layout">
            <CreditCardVisual
              account={activeCard}
              availableLimit={cardStatement.availableLimit}
              usedDebt={cardStatement.totalDebt}
            />

            <div className="ck-stack ck-cc-statement-details">
              <div className="ck-row">
                <Badge tone="brand">{activeCard.name}</Badge>
                {activeCard.credit?.last4 && (
                  <Badge tone="neutral">•••• {activeCard.credit.last4}</Badge>
                )}
                <span className="ck-muted num">
                  Dönem: {cardStatement.periodStart} – {cardStatement.periodEnd}
                </span>
                <span className="ck-muted num">Son Ödeme: {cardStatement.dueDate}</span>
              </div>

              <div className="ck-kv-grid ck-kv-grid--3">
                <div className="ck-kv">
                  <span className="ck-kv__label">Devreden Borç</span>
                  <span className="ck-kv__value num privacy-blur">
                    {formatTRY(cardStatement.previousBalance)}
                  </span>
                </div>
                <div className="ck-kv">
                  <span className="ck-kv__label">Dönem Harcaması</span>
                  <span className="ck-kv__value num privacy-blur">
                    {formatTRY(cardStatement.periodExpenses)}
                  </span>
                </div>
                <div className="ck-kv">
                  <span className="ck-kv__label">Dönem Ödemesi</span>
                  <span className="ck-kv__value num privacy-blur">
                    {formatTRY(cardStatement.periodPayments)}
                  </span>
                </div>
                <div className="ck-kv">
                  <span className="ck-kv__label">Ekstre Borcu</span>
                  <span className="ck-kv__value ck-amount--expense num privacy-blur">
                    {formatTRY(cardStatement.statementDebt)}
                  </span>
                </div>
                <div className="ck-kv">
                  <span className="ck-kv__label">Güncel Toplam Borç</span>
                  <span className="ck-kv__value num privacy-blur">
                    {formatTRY(cardStatement.totalDebt)}
                  </span>
                </div>
                <div className="ck-kv">
                  <span className="ck-kv__label">Kullanılabilir Limit</span>
                  <span className="ck-kv__value ck-amount--income num privacy-blur">
                    {formatTRY(cardStatement.availableLimit)}
                  </span>
                </div>
              </div>

              <div className="ck-row">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    openPayDebtModal(
                      activeCard,
                      cardStatement.statementDebt > 0
                        ? cardStatement.statementDebt
                        : cardStatement.totalDebt,
                    )
                  }
                >
                  Borç Öde
                </Button>
                {onQuickAddForCard && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onQuickAddForCard(activeCard.id)}
                  >
                    <Plus size={15} aria-hidden="true" />
                    <span>Bu Karta Harcama / Taksit Ekle</span>
                  </Button>
                )}
              </div>

              <span className="ck-muted">
                Kesim günü: Her ayın {parseISODate(cardStatement.periodEnd).day}. günü · Hafta sonu
                ve resmi tatillerde son ödeme bir sonraki iş gününe kayar.
              </span>
            </div>
          </div>
        </Card>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingAccount ? 'Hesabı Düzenle' : 'Yeni Hesap Ekle'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" disabled={submitting} onClick={() => setFormOpen(false)}>
              Vazgeç
            </Button>
            <Button variant="primary" disabled={submitting} onClick={() => void handleSaveAccount()}>
              {editingAccount ? 'Güncelle' : 'Oluştur'}
            </Button>
          </>
        }
      >
        <div className="ck-stack">
          <Input
            label="Hesap Adı"
            placeholder="Örn. Garanti Bonus"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={formErrors.name}
            required
          />
          <Select
            label="Hesap Türü"
            options={ACCOUNT_TYPE_OPTIONS}
            value={type}
            onChange={(e) => setType(e.target.value as AccountType)}
          />
          <MoneyInput
            label={type === 'credit' ? 'Açılış Bakiyesi (Opsiyonel)' : 'Açılış Bakiyesi'}
            value={openingBalance}
            onChange={setOpeningBalance}
            allowNegative={type === 'credit'}
            hint={type === 'credit' ? 'Mevcut borç varsa eksi (-) girin' : undefined}
          />

          {type === 'credit' && (
            <>
              <MoneyInput
                label="Kart Limiti"
                value={creditLimit}
                onChange={setCreditLimit}
                error={formErrors.limit}
                required
              />
              <div className="ck-form-grid ck-form-grid--2">
                <Input
                  label="Hesap Kesim Günü (1–31)"
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={cutoffDay}
                  onChange={(e) => setCutoffDay(maskDigits(e.target.value, 2))}
                  error={formErrors.cutoffDay}
                  required
                />
                <Input
                  label="Son Ödeme (+Gün)"
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={dueOffsetDays}
                  onChange={(e) => setDueOffsetDays(maskDigits(e.target.value, 2))}
                  error={formErrors.dueOffsetDays}
                  required
                />
              </div>
              <div className="ck-form-grid ck-form-grid--2">
                <Input
                  label="Kart Markası (Opsiyonel)"
                  placeholder="Örn. Visa / Mastercard"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                />
                <Input
                  label="Son 4 Hane (Opsiyonel)"
                  type="text"
                  inputMode="numeric"
                  placeholder="1234"
                  maxLength={4}
                  value={last4}
                  onChange={(e) => setLast4(maskDigits(e.target.value, 4))}
                  error={formErrors.last4}
                />
              </div>
              <div className="ck-form-grid ck-form-grid--2">
                <Input
                  label="Son Kullanma (AA/YY)"
                  type="text"
                  inputMode="numeric"
                  placeholder="AA/YY"
                  maxLength={5}
                  value={expiry}
                  onChange={(e) => setExpiry(maskCardExpiry(e.target.value))}
                  error={formErrors.expiry}
                />
                <div className="ck-field">
                  <span className="ck-field__label">Kart Rengi</span>
                  <div className="ck-cc-swatches" role="group" aria-label="Kart Rengi">
                    {CARD_THEME_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`ck-cc-swatch ck-cc-swatch--${opt.value}${
                          cardTheme === opt.value ? ' ck-cc-swatch--active' : ''
                        }`}
                        aria-label={opt.label}
                        aria-pressed={cardTheme === opt.value}
                        title={opt.label}
                        onClick={() => setCardTheme(opt.value)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </Modal>

      <Modal
        open={payDebtCard !== null}
        onClose={() => setPayDebtCard(null)}
        title={payDebtCard ? `${payDebtCard.name} — Borç Öde` : 'Borç Öde'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" disabled={submitting} onClick={() => setPayDebtCard(null)}>
              Vazgeç
            </Button>
            <Button variant="primary" disabled={submitting} onClick={() => void handlePayDebtSubmit()}>
              Ödemeyi Kaydet
            </Button>
          </>
        }
      >
        <div className="ck-stack">
          <p className="ck-muted">
            Kart borç ödemesi transfer olarak kaydedilir; gider raporlarına çift yazılmaz.
          </p>
          <Select
            label="Kaynak Hesap"
            options={nonCreditActiveAccounts.map((a) => ({ value: a.id, label: a.name }))}
            value={paySourceId}
            onChange={(e) => setPaySourceId(e.target.value)}
            error={payErrors.sourceAccountId}
            placeholder="Kaynak hesap seçin"
            required
          />
          <MoneyInput
            label="Ödeme Tutarı"
            value={payAmount}
            onChange={setPayAmount}
            error={payErrors.amount}
            required
          />
          <DateInput
            label="Ödeme Tarihi"
            value={payDate}
            onChange={(e) => setPayDate(e.target.value)}
            error={payErrors.date}
            required
          />
        </div>
      </Modal>
    </div>
  );
}
