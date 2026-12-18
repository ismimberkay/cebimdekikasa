import { useId, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  Check,
  Compass,
  CreditCard,
  Inbox,
  PieChart,
  Plus,
  Wallet,
  X,
} from 'lucide-react';
import { getTodayISO, useAppData } from '../../app/AppDataContext';
import type { RouteId } from '../../app/router';
import {
  addDays,
  addMonthsClamped,
  compareISODate,
  daysInMonth,
  formatISODate,
  getYearMonth,
  isValidISODate,
  parseISODate,
} from '../../core/dates';
import { calculateCashback, formatTRY } from '../../core/money';
import type { Money, Transaction } from '../../core/types';
import { db } from '../../data/db';
import {
  createCategory,
  createInstallments,
  createTransaction,
} from '../../data/repositories';
import { evaluateBudgets } from '../../domain/budget';
import { calculateNetWorth, calculatePeriodCashflow } from '../../domain/ledger';
import { calculatePortfolio } from '../../domain/portfolio';
import { getCardStatement } from '../../domain/statement';
import {
  Badge,
  BarChart,
  Button,
  Card,
  DateInput,
  DonutChart,
  EmptyState,
  Input,
  MoneyInput,
  ProgressBar,
  Select,
  StatCard,
  useToast,
} from '../../ui';
import type { BarChartDatum, DonutSlice } from '../../ui';
import { getPayeeSuggestions } from '../transactions/payeeSuggestions';

export interface DashboardPageProps {
  onNavigate: (route: RouteId) => void;
  onQuickAdd: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onStartTour?: () => void;
}

const MONTH_SHORT_TR = [
  'Oca',
  'Şub',
  'Mar',
  'Nis',
  'May',
  'Haz',
  'Tem',
  'Ağu',
  'Eyl',
  'Eki',
  'Kas',
  'Ara',
];

interface UpcomingItem {
  id: string;
  title: string;
  date: string;
  amount: Money;
  kind: 'card' | 'recurring';
  subtitle: string;
}

interface QuickExpenseErrors {
  amount?: string;
  accountId?: string;
  date?: string;
  installmentCount?: string;
}

export function DashboardPage({
  onNavigate,
  onQuickAdd,
  onEditTransaction,
  onStartTour,
}: DashboardPageProps) {
  const {
    accounts,
    activeAccounts,
    categories,
    transactions,
    recurringRules,
    assetTrades,
    budgets,
    marketPrices,
    loading,
    onboardingDone,
    tourDismissed,
    dismissTour,
    refresh,
  } = useAppData();
  const { showToast } = useToast();
  const quickPayeeListId = useId();

  const today = useMemo(() => getTodayISO(), []);
  const currentYM = useMemo(() => getYearMonth(today), [today]);
  const { year: curYear, month: curMonth } = useMemo(() => parseISODate(today), [today]);

  const [quickPayee, setQuickPayee] = useState('');
  const [quickAmount, setQuickAmount] = useState<Money | null>(null);
  const [quickAccountId, setQuickAccountId] = useState('');
  const [quickCategoryId, setQuickCategoryId] = useState('');
  const [quickDate, setQuickDate] = useState(() => getTodayISO());
  const [quickInstallments, setQuickInstallments] = useState('1');
  const [quickErrors, setQuickErrors] = useState<QuickExpenseErrors>({});
  const [quickSaving, setQuickSaving] = useState(false);

  const [addingQuickCat, setAddingQuickCat] = useState(false);
  const [newQuickCatName, setNewQuickCatName] = useState('');
  const [newQuickCatError, setNewQuickCatError] = useState<string | undefined>(undefined);
  const [savingQuickCat, setSavingQuickCat] = useState(false);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.kind === 'expense'),
    [categories],
  );
  const payeeSuggestions = useMemo(() => getPayeeSuggestions(transactions), [transactions]);

  const effectiveQuickAccountId = useMemo(() => {
    if (quickAccountId && activeAccounts.some((a) => a.id === quickAccountId)) {
      return quickAccountId;
    }
    return activeAccounts[0]?.id ?? '';
  }, [quickAccountId, activeAccounts]);

  const effectiveQuickCategoryId = useMemo(() => {
    if (quickCategoryId && expenseCategories.some((c) => c.id === quickCategoryId)) {
      return quickCategoryId;
    }
    return expenseCategories[0]?.id ?? '';
  }, [quickCategoryId, expenseCategories]);

  const selectedQuickAccount = useMemo(
    () => activeAccounts.find((a) => a.id === effectiveQuickAccountId),
    [activeAccounts, effectiveQuickAccountId],
  );
  const showQuickInstallments = selectedQuickAccount?.type === 'credit';

  const handleQuickAddCategory = async () => {
    const trimmed = newQuickCatName.trim();
    if (trimmed.length === 0) {
      setNewQuickCatError('Kategori adı girin.');
      return;
    }
    setNewQuickCatError(undefined);
    setSavingQuickCat(true);
    try {
      const created = await createCategory(db, {
        name: trimmed,
        kind: 'expense',
        color: '#3B82F6',
        icon: 'tag',
      });
      await refresh();
      setQuickCategoryId(created.id);
      setNewQuickCatName('');
      setAddingQuickCat(false);
      showToast({ message: `"${created.name}" kategorisi eklendi.`, tone: 'success' });
    } catch (err) {
      setNewQuickCatError(
        err instanceof Error && err.message.includes('already exists')
          ? 'Bu kategori zaten mevcut.'
          : 'Kategori eklenemedi.',
      );
    } finally {
      setSavingQuickCat(false);
    }
  };

  const handleQuickExpenseSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const errs: QuickExpenseErrors = {};

    if (quickAmount === null || !Number.isFinite(quickAmount) || quickAmount <= 0) {
      errs.amount = 'Geçerli bir tutar girin.';
    }
    if (!effectiveQuickAccountId) {
      errs.accountId = 'Hesap veya kart seçin.';
    }
    if (!isValidISODate(quickDate)) {
      errs.date = 'Geçerli bir tarih girin.';
    }
    const parsedInst = Number.parseInt(quickInstallments, 10);
    if (
      showQuickInstallments &&
      (!Number.isInteger(parsedInst) || parsedInst < 1 || parsedInst > 24)
    ) {
      errs.installmentCount = 'Taksit 1–24 arası olmalıdır.';
    }

    if (Object.keys(errs).length > 0) {
      setQuickErrors(errs);
      return;
    }

    setQuickErrors({});
    setQuickSaving(true);
    try {
      const safeAmount = quickAmount as Money;
      const trimmedPayee = quickPayee.trim();

      if (showQuickInstallments && parsedInst > 1) {
        await createInstallments(db, {
          totalAmount: safeAmount,
          count: parsedInst,
          startDate: quickDate,
          accountId: effectiveQuickAccountId,
          ...(effectiveQuickCategoryId ? { categoryId: effectiveQuickCategoryId } : {}),
          ...(trimmedPayee.length > 0 ? { payee: trimmedPayee } : {}),
        });
        await refresh();
        showToast({
          message: `${parsedInst} taksit (${formatTRY(safeAmount)}) kaydedildi.`,
          tone: 'success',
        });
      } else {
        await createTransaction(db, {
          type: 'expense',
          amount: safeAmount,
          date: quickDate,
          accountId: effectiveQuickAccountId,
          ...(effectiveQuickCategoryId ? { categoryId: effectiveQuickCategoryId } : {}),
          ...(trimmedPayee.length > 0 ? { payee: trimmedPayee } : {}),
        });
        await refresh();
        showToast({
          message: `${formatTRY(safeAmount)} harcama kaydedildi.`,
          tone: 'success',
        });
      }

      setQuickPayee('');
      setQuickAmount(null);
      setQuickInstallments('1');
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Harcama kaydedilemedi.',
        tone: 'danger',
      });
    } finally {
      setQuickSaving(false);
    }
  };

  const monthStart = formatISODate(curYear, curMonth, 1);
  const monthEnd = formatISODate(curYear, curMonth, daysInMonth(curYear, curMonth));

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );
  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts],
  );

  const portfolio = useMemo(
    () => calculatePortfolio(assetTrades, marketPrices),
    [assetTrades, marketPrices],
  );

  const netWorth = useMemo(
    () =>
      calculateNetWorth(
        accounts,
        transactions,
        portfolio.totalCurrentValue ?? portfolio.totalCost,
      ),
    [accounts, transactions, portfolio.totalCurrentValue, portfolio.totalCost],
  );

  const monthCashflow = useMemo(
    () => calculatePeriodCashflow(transactions, monthStart, monthEnd),
    [transactions, monthStart, monthEnd],
  );

  const budgetEvaluations = useMemo(
    () => evaluateBudgets(budgets, transactions, currentYM),
    [budgets, transactions, currentYM],
  );

  const overallBudget = useMemo(
    () => budgetEvaluations.find((b) => b.categoryId === undefined),
    [budgetEvaluations],
  );

  const topBudgets = useMemo(
    () =>
      [...budgetEvaluations]
        .sort((a, b) => b.ratio - a.ratio)
        .slice(0, 4),
    [budgetEvaluations],
  );

  const last6MonthsData = useMemo<BarChartDatum[]>(() => {
    const items: BarChartDatum[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const refIso = addMonthsClamped(monthStart, -i);
      const { year, month } = parseISODate(refIso);
      const start = formatISODate(year, month, 1);
      const end = formatISODate(year, month, daysInMonth(year, month));
      const flow = calculatePeriodCashflow(transactions, start, end);
      items.push({
        label: MONTH_SHORT_TR[month - 1] ?? `${month}`,
        income: flow.income,
        expense: flow.expense,
      });
    }
    return items;
  }, [monthStart, transactions]);

  const categorySlices = useMemo<DonutSlice[]>(() => {
    const totals = new Map<string, Money>();
    for (const tx of transactions) {
      if (tx.type !== 'expense' || tx.assetTradeId !== undefined) {
        continue;
      }
      if (compareISODate(tx.date, monthStart) < 0 || compareISODate(tx.date, monthEnd) > 0) {
        continue;
      }
      const key = tx.categoryId ?? 'uncategorized';
      totals.set(key, (totals.get(key) ?? 0) + tx.amount);
    }

    return Array.from(totals.entries())
      .map(([catId, value]) => {
        const cat = categoryMap.get(catId);
        return {
          id: catId,
          label: cat?.name ?? 'Diğer',
          value,
          color: cat?.color ?? '#6B7280',
        };
      })
      .sort((a, b) => b.value - a.value);
  }, [transactions, monthStart, monthEnd, categoryMap]);

  const upcomingItems = useMemo<UpcomingItem[]>(() => {
    const limitDate = addDays(today, 14);
    const prevMonthRef = addMonthsClamped(monthStart, -1);
    const prevYM = getYearMonth(prevMonthRef);
    const nextMonthRef = addMonthsClamped(monthStart, 1);
    const nextYM = getYearMonth(nextMonthRef);
    const items: UpcomingItem[] = [];

    for (const acc of accounts) {
      if (acc.archived || acc.type !== 'credit' || !acc.credit) {
        continue;
      }
      for (const ym of [prevYM, currentYM, nextYM]) {
        const st = getCardStatement(acc, transactions, ym);
        if (
          st.statementDebt > 0 &&
          compareISODate(st.dueDate, today) >= 0 &&
          compareISODate(st.dueDate, limitDate) <= 0
        ) {
          items.push({
            id: `card-${acc.id}-${ym}`,
            title: `${acc.name} Son Ödeme`,
            date: st.dueDate,
            amount: st.statementDebt,
            kind: 'card',
            subtitle: 'Kredi kartı ekstresi',
          });
        }
      }
    }

    for (const rule of recurringRules) {
      if (!rule.active || rule.kind !== 'expense') {
        continue;
      }
      for (const ref of [monthStart, nextMonthRef]) {
        const { year, month } = parseISODate(ref);
        const clampedDay = Math.min(rule.dayOfMonth, daysInMonth(year, month));
        const occDate = formatISODate(year, month, clampedDay);
        const occYM = getYearMonth(occDate);
        if (
          rule.lastPostedPeriod !== occYM &&
          compareISODate(occDate, rule.startDate) >= 0 &&
          compareISODate(occDate, today) >= 0 &&
          compareISODate(occDate, limitDate) <= 0
        ) {
          const cb = calculateCashback(rule.amount, rule.cashback, occDate);
          items.push({
            id: `rec-${rule.id}-${occYM}`,
            title: rule.name,
            date: occDate,
            amount: rule.amount - cb,
            kind: 'recurring',
            subtitle: rule.autoPost ? 'Otomatik ödeme' : 'Manuel onay bekliyor',
          });
        }
      }
    }

    return items.sort((a, b) => compareISODate(a.date, b.date));
  }, [accounts, transactions, recurringRules, today, currentYM, monthStart]);

  const upcoming7Days = useMemo(() => {
    const end7 = addDays(today, 7);
    const within7 = upcomingItems.filter((item) => compareISODate(item.date, end7) <= 0);
    const total = within7.reduce((sum, item) => sum + item.amount, 0);
    return { count: within7.length, total };
  }, [upcomingItems, today]);

  const recentTransactions = useMemo(() => transactions.slice(0, 8), [transactions]);

  const expenseSubtitle = overallBudget
    ? `Bütçenin %${Math.round(overallBudget.ratio * 100)}'i`
    : 'Aylık bütçe tanımlı değil';

  return (
    <div className="ck-stack">
      <div className="ck-page-header">
        <div>
          <h1 className="ck-page-title">Genel Bakış</h1>
          <p className="ck-page-subtitle">{MONTH_SHORT_TR[curMonth - 1]} {curYear} finansal özeti</p>
        </div>
        <Button variant="primary" size="sm" onClick={onQuickAdd}>
          Yeni İşlem
        </Button>
      </div>

      {!loading && onboardingDone && !tourDismissed && onStartTour && (
        <div className="ck-tour-banner" role="region" aria-label="Uygulama turu daveti">
          <div className="ck-tour-banner__main">
            <span className="ck-tour-banner__icon" aria-hidden="true">
              <Compass size={18} />
            </span>
            <div className="ck-tour-banner__text">
              <strong className="ck-tour-banner__title">
                Yeni misiniz? Uygulamayı 1 dakikada keşfedin.
              </strong>
              <span className="ck-tour-banner__desc">
                İki aşamalı kısa tur ile temel işlemleri ve ileri özellikleri hızlıca görün.
              </span>
            </div>
          </div>
          <div className="ck-tour-banner__actions">
            <Button variant="primary" size="sm" onClick={onStartTour}>
              Tura Başla
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void dismissTour()}>
              Şimdi değil
            </Button>
            <button
              type="button"
              className="ck-icon-btn"
              aria-label="Tur davetini kapat"
              onClick={() => void dismissTour()}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="ck-grid-stats">
        <StatCard
          title="Net Varlık"
          value={formatTRY(netWorth)}
          subtitle={`${accounts.filter((a) => !a.archived).length} aktif hesap`}
          tone="brand"
          icon={<Wallet size={18} />}
          privateValue
        />
        <StatCard
          title="Bu Ay Gider"
          value={formatTRY(monthCashflow.expense)}
          subtitle={expenseSubtitle}
          tone="danger"
          icon={<ArrowUpRight size={18} />}
          privateValue
        />
        <StatCard
          title="Bu Ay Gelir"
          value={formatTRY(monthCashflow.income)}
          subtitle={
            <>
              Net: <span className="num privacy-blur">{formatTRY(monthCashflow.net)}</span>
            </>
          }
          tone="success"
          icon={<ArrowDownLeft size={18} />}
          privateValue
        />
        <StatCard
          title="Yaklaşan 7 Gün"
          value={formatTRY(upcoming7Days.total)}
          subtitle={`${upcoming7Days.count} yaklaşan ödeme`}
          tone="warning"
          icon={<CalendarClock size={18} />}
          privateValue
        />
      </div>

      <Card title="Hızlı Harcama Ekle" compact>
        <form className="ck-stack" onSubmit={(e) => void handleQuickExpenseSubmit(e)} noValidate>
          <div className="ck-quick-expense-grid">
            <Input
              label="Harcama Yeri"
              placeholder="Örn. Migros, Kahve"
              value={quickPayee}
              list={quickPayeeListId}
              onChange={(e) => setQuickPayee(e.target.value)}
            />
            <MoneyInput
              label="Tutar"
              value={quickAmount}
              onChange={(val) => {
                setQuickAmount(val);
                if (quickErrors.amount) {
                  setQuickErrors((prev) => ({ ...prev, amount: undefined }));
                }
              }}
              error={quickErrors.amount}
              required
            />
            <Select
              label="Hesap / Kart"
              options={activeAccounts.map((a) => ({ value: a.id, label: a.name }))}
              value={effectiveQuickAccountId}
              onChange={(e) => {
                setQuickAccountId(e.target.value);
                setQuickInstallments('1');
              }}
              error={quickErrors.accountId}
              placeholder="Hesap seçin"
            />
            <div className="ck-cat-select-row">
              <Select
                label="Kategori"
                options={expenseCategories.map((c) => ({ value: c.id, label: c.name }))}
                value={effectiveQuickCategoryId}
                onChange={(e) => setQuickCategoryId(e.target.value)}
                placeholder="Kategori seçin"
              />
              <button
                type="button"
                className="ck-cat-add-trigger"
                aria-label="Hızlı yeni kategori ekle"
                aria-expanded={addingQuickCat}
                title="Yeni kategori ekle"
                onClick={() => {
                  setAddingQuickCat((prev) => !prev);
                  setNewQuickCatError(undefined);
                }}
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            </div>
            <DateInput
              label="Tarih"
              value={quickDate}
              onChange={(e) => setQuickDate(e.target.value)}
              error={quickErrors.date}
            />
            {showQuickInstallments && (
              <Input
                label="Taksit (1–24)"
                type="number"
                min={1}
                max={24}
                value={quickInstallments}
                onChange={(e) => setQuickInstallments(e.target.value)}
                error={quickErrors.installmentCount}
              />
            )}
          </div>

          <datalist id={quickPayeeListId}>
            {payeeSuggestions.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>

          {addingQuickCat && (
            <div className="ck-inline-cat-add">
              <div className="ck-inline-cat-add__row">
                <input
                  type="text"
                  className="ck-field__control"
                  aria-label="Hızlı yeni kategori adı"
                  placeholder="Yeni gider kategorisi adı"
                  value={newQuickCatName}
                  onChange={(e) => {
                    setNewQuickCatName(e.target.value);
                    if (newQuickCatError) {
                      setNewQuickCatError(undefined);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleQuickAddCategory();
                    } else if (e.key === 'Escape') {
                      setAddingQuickCat(false);
                    }
                  }}
                />
                <Button
                  variant="primary"
                  size="sm"
                  disabled={savingQuickCat}
                  onClick={() => void handleQuickAddCategory()}
                >
                  <Check size={14} aria-hidden="true" />
                  <span>Ekle</span>
                </Button>
                <button
                  type="button"
                  className="ck-icon-btn"
                  aria-label="Hızlı kategori eklemeyi kapat"
                  onClick={() => {
                    setAddingQuickCat(false);
                    setNewQuickCatError(undefined);
                  }}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              {newQuickCatError && (
                <span className="ck-field__error" role="alert">
                  {newQuickCatError}
                </span>
              )}
            </div>
          )}

          <div className="ck-quick-expense-footer">
            <span className="ck-muted">
              Gelir veya transfer için üstteki &ldquo;Yeni İşlem&rdquo; düğmesini ya da N tuşunu
              kullanabilirsiniz.
            </span>
            <Button type="submit" variant="primary" size="sm" disabled={quickSaving}>
              Kaydet
            </Button>
          </div>
        </form>
      </Card>

      <div className="ck-grid-2">
        <Card
          title="Son 6 Ay Gelir ve Gider"
          action={
            <Button variant="ghost" size="sm" onClick={() => onNavigate('analysis')}>
              Detay
            </Button>
          }
        >
          <BarChart
            data={last6MonthsData}
            ariaLabel="Son 6 ay gelir ve gider karşılaştırma grafiği"
          />
        </Card>

        <Card
          title="Bu Ay Kategori Dağılımı"
          action={
            <Button variant="ghost" size="sm" onClick={() => onNavigate('budgets')}>
              Bütçeler
            </Button>
          }
        >
          {categorySlices.length > 0 ? (
            <div className="ck-stack">
              <DonutChart
                slices={categorySlices.slice(0, 6)}
                ariaLabel="Bu ay kategori gider dağılımı"
                centerLabel="Bu Ay"
                centerValue={formatTRY(monthCashflow.expense)}
              />
              {topBudgets.length > 0 && (
                <div className="ck-stack">
                  <hr className="ck-divider" />
                  {topBudgets.map((b) => {
                    const label = b.categoryId
                      ? (categoryMap.get(b.categoryId)?.name ?? 'Kategori')
                      : 'Genel Aylık Bütçe';
                    return (
                      <ProgressBar
                        key={b.budgetId}
                        label={label}
                        value={b.spent}
                        max={b.limit}
                        status={b.status}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <EmptyState
              icon={<PieChart size={22} />}
              title="Bu ay henüz gider yok"
              description="Gider eklediğinizde kategori dağılımı burada görünecektir."
              action={{ label: 'İşlem Ekle', onClick: onQuickAdd }}
            />
          )}
        </Card>
      </div>

      <Card title="Hızlı Harcama Ekle" compact>
        <form className="ck-stack" onSubmit={(e) => void handleQuickExpenseSubmit(e)} noValidate>
          <div className="ck-quick-expense-grid">
            <Input
              label="Harcama Yeri"
              placeholder="Örn. Migros, Kahve"
              value={quickPayee}
              list={quickPayeeListId}
              onChange={(e) => setQuickPayee(e.target.value)}
            />
            <MoneyInput
              label="Tutar"
              value={quickAmount}
              onChange={(val) => {
                setQuickAmount(val);
                if (quickErrors.amount) {
                  setQuickErrors((prev) => ({ ...prev, amount: undefined }));
                }
              }}
              error={quickErrors.amount}
              required
            />
            <Select
              label="Hesap / Kart"
              options={activeAccounts.map((a) => ({ value: a.id, label: a.name }))}
              value={effectiveQuickAccountId}
              onChange={(e) => {
                setQuickAccountId(e.target.value);
                setQuickInstallments('1');
              }}
              error={quickErrors.accountId}
              placeholder="Hesap seçin"
            />
            <div className="ck-cat-select-row">
              <Select
                label="Kategori"
                options={expenseCategories.map((c) => ({ value: c.id, label: c.name }))}
                value={effectiveQuickCategoryId}
                onChange={(e) => setQuickCategoryId(e.target.value)}
                placeholder="Kategori seçin"
              />
              <button
                type="button"
                className="ck-cat-add-trigger"
                aria-label="Hızlı yeni kategori ekle"
                aria-expanded={addingQuickCat}
                title="Yeni kategori ekle"
                onClick={() => {
                  setAddingQuickCat((prev) => !prev);
                  setNewQuickCatError(undefined);
                }}
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            </div>
            <DateInput
              label="Tarih"
              value={quickDate}
              onChange={(e) => setQuickDate(e.target.value)}
              error={quickErrors.date}
            />
            {showQuickInstallments && (
              <Input
                label="Taksit (1–24)"
                type="number"
                min={1}
                max={24}
                value={quickInstallments}
                onChange={(e) => setQuickInstallments(e.target.value)}
                error={quickErrors.installmentCount}
              />
            )}
          </div>

          <datalist id={quickPayeeListId}>
            {payeeSuggestions.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>

          {addingQuickCat && (
            <div className="ck-inline-cat-add">
              <div className="ck-inline-cat-add__row">
                <input
                  type="text"
                  className="ck-field__control"
                  aria-label="Hızlı yeni kategori adı"
                  placeholder="Yeni gider kategorisi adı"
                  value={newQuickCatName}
                  onChange={(e) => {
                    setNewQuickCatName(e.target.value);
                    if (newQuickCatError) {
                      setNewQuickCatError(undefined);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleQuickAddCategory();
                    } else if (e.key === 'Escape') {
                      setAddingQuickCat(false);
                    }
                  }}
                />
                <Button
                  variant="primary"
                  size="sm"
                  disabled={savingQuickCat}
                  onClick={() => void handleQuickAddCategory()}
                >
                  <Check size={14} aria-hidden="true" />
                  <span>Ekle</span>
                </Button>
                <button
                  type="button"
                  className="ck-icon-btn"
                  aria-label="Hızlı kategori eklemeyi kapat"
                  onClick={() => {
                    setAddingQuickCat(false);
                    setNewQuickCatError(undefined);
                  }}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              {newQuickCatError && (
                <span className="ck-field__error" role="alert">
                  {newQuickCatError}
                </span>
              )}
            </div>
          )}

          <div className="ck-quick-expense-footer">
            <span className="ck-muted">
              Gelir veya transfer için üstteki &ldquo;Yeni İşlem&rdquo; düğmesini ya da N tuşunu
              kullanabilirsiniz.
            </span>
            <Button type="submit" variant="primary" size="sm" disabled={quickSaving}>
              Kaydet
            </Button>
          </div>
        </form>
      </Card>

      <div className="ck-grid-2">
        <Card
          title="Son İşlemler"
          action={
            <Button variant="ghost" size="sm" onClick={() => onNavigate('transactions')}>
              Tümünü Gör
            </Button>
          }
        >
          {recentTransactions.length > 0 ? (
            <div className="ck-list">
              {recentTransactions.map((tx) => {
                const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                const acc = accountMap.get(tx.accountId);
                const toAcc = tx.toAccountId ? accountMap.get(tx.toAccountId) : undefined;
                const sign = tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '';
                return (
                  <div
                    key={tx.id}
                    className="ck-list-item ck-list-item--clickable"
                    role="button"
                    tabIndex={0}
                    onClick={() => onEditTransaction(tx)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onEditTransaction(tx);
                      }
                    }}
                  >
                    <div className="ck-list-item__main">
                      <span className="ck-list-item__title">
                        {tx.payee || cat?.name || (tx.type === 'transfer' ? 'Transfer' : 'İşlem')}
                      </span>
                      <div className="ck-list-item__meta">
                        <span className="num">{tx.date}</span>
                        <span>·</span>
                        <span>
                          {tx.type === 'transfer' && toAcc
                            ? `${acc?.name ?? ''} → ${toAcc.name}`
                            : (acc?.name ?? '')}
                        </span>
                        {cat && <Badge tone="neutral">{cat.name}</Badge>}
                      </div>
                    </div>
                    <div className="ck-list-item__right">
                      <span className={`ck-amount ck-amount--${tx.type} num privacy-blur`}>
                        {sign}
                        {formatTRY(tx.amount)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<Inbox size={22} />}
              title="Henüz işlem yok"
              description="İlk gelir veya gider kaydınızı ekleyerek bütçenizi takip etmeye başlayın."
              action={{ label: 'İşlem Ekle', onClick: onQuickAdd }}
            />
          )}
        </Card>

        <Card
          title="Yaklaşan Ödemeler (14 Gün)"
          action={
            <Button variant="ghost" size="sm" onClick={() => onNavigate('recurring')}>
              Planlar
            </Button>
          }
        >
          {upcomingItems.length > 0 ? (
            <div className="ck-list">
              {upcomingItems.map((item) => (
                <div key={item.id} className="ck-list-item">
                  <div className="ck-list-item__main">
                    <span className="ck-list-item__title">{item.title}</span>
                    <div className="ck-list-item__meta">
                      <span className="num">{item.date}</span>
                      <span>·</span>
                      <span>{item.subtitle}</span>
                    </div>
                  </div>
                  <div className="ck-list-item__right">
                    <Badge tone={item.kind === 'card' ? 'warning' : 'brand'}>
                      {item.kind === 'card' ? <CreditCard size={12} /> : <CalendarClock size={12} />}
                      <span>{item.kind === 'card' ? 'Kart' : 'Plan'}</span>
                    </Badge>
                    <span className="ck-amount ck-amount--expense num privacy-blur">
                      {formatTRY(item.amount)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<CalendarClock size={22} />}
              title="Yaklaşan ödeme yok"
              description="Önümüzdeki 14 gün içinde kart son ödeme günü veya düzenli ödeme bulunmuyor."
            />
          )}
        </Card>
      </div>
    </div>
  );
}
