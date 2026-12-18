import { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, CreditCard } from 'lucide-react';
import { getTodayISO, useAppData } from '../../app/AppDataContext';
import {
  addMonthsClamped,
  compareISODate,
  daysInMonth,
  formatISODate,
  getYearMonth,
  isTRHoliday,
} from '../../core/dates';
import { calculateCashback, formatTRY } from '../../core/money';
import type { ISODate, Money, RecurringRule, Transaction, YearMonth } from '../../core/types';
import { getCardStatement } from '../../domain/statement';
import { Badge, Card, EmptyState } from '../../ui';

const WEEKDAYS_TR = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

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

function formatCompactTL(kurus: Money): string {
  const tl = kurus / 100;
  if (tl >= 1_000_000) {
    return `${(tl / 1_000_000).toFixed(1)}M`;
  }
  if (tl >= 1_000) {
    return `${(tl / 1_000).toFixed(1)}B`;
  }
  return `${Math.round(tl)}`;
}

interface DaySummary {
  iso: ISODate;
  day: number;
  income: Money;
  expense: Money;
  transactions: Transaction[];
  cardDues: Array<{ cardName: string; amount: Money }>;
  recurring: Array<{ rule: RecurringRule; netAmount: Money }>;
  isHoliday: boolean;
  isNeutral: boolean;
}

export function CalendarPage() {
  const { accounts, categories, transactions, recurringRules } = useAppData();

  const today = useMemo(() => getTodayISO(), []);
  const [selectedYM, setSelectedYM] = useState<YearMonth>(() => getYearMonth(today));
  const [selectedDate, setSelectedDate] = useState<ISODate>(today);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const firstTxDate = useMemo<ISODate | null>(() => {
    if (transactions.length === 0) {
      return null;
    }
    let earliest = transactions[0]?.date ?? null;
    for (const tx of transactions) {
      if (earliest === null || compareISODate(tx.date, earliest) < 0) {
        earliest = tx.date;
      }
    }
    return earliest;
  }, [transactions]);

  const calendarData = useMemo(() => {
    const [year, month] = selectedYM.split('-').map(Number);
    const safeYear = year ?? 2026;
    const safeMonth = month ?? 1;
    const totalDays = daysInMonth(safeYear, safeMonth);
    const firstDow = new Date(Date.UTC(safeYear, safeMonth - 1, 1)).getUTCDay();
    const leadingBlanks = (firstDow + 6) % 7;

    const txByDate = new Map<ISODate, Transaction[]>();
    for (const tx of transactions) {
      if (getYearMonth(tx.date) !== selectedYM) {
        continue;
      }
      const list = txByDate.get(tx.date) ?? [];
      list.push(tx);
      txByDate.set(tx.date, list);
    }

    const cardDuesByDate = new Map<ISODate, Array<{ cardName: string; amount: Money }>>();
    const prevYM = shiftYearMonth(selectedYM, -1);
    for (const acc of accounts) {
      if (acc.archived || acc.type !== 'credit' || !acc.credit) {
        continue;
      }
      for (const ym of [prevYM, selectedYM]) {
        const st = getCardStatement(acc, transactions, ym);
        if (getYearMonth(st.dueDate) === selectedYM) {
          const list = cardDuesByDate.get(st.dueDate) ?? [];
          list.push({ cardName: acc.name, amount: st.statementDebt });
          cardDuesByDate.set(st.dueDate, list);
        }
      }
    }

    const recurringByDate = new Map<ISODate, Array<{ rule: RecurringRule; netAmount: Money }>>();
    for (const rule of recurringRules) {
      if (!rule.active) {
        continue;
      }
      const clampedDay = Math.min(rule.dayOfMonth, totalDays);
      const iso = formatISODate(safeYear, safeMonth, clampedDay);
      if (compareISODate(iso, rule.startDate) < 0) {
        continue;
      }
      const cb = rule.kind === 'expense' ? calculateCashback(rule.amount, rule.cashback, iso) : 0;
      const list = recurringByDate.get(iso) ?? [];
      list.push({ rule, netAmount: rule.amount - cb });
      recurringByDate.set(iso, list);
    }

    const days: DaySummary[] = [];
    for (let d = 1; d <= totalDays; d += 1) {
      const iso = formatISODate(safeYear, safeMonth, d);
      const dayTxs = txByDate.get(iso) ?? [];
      let income = 0;
      let expense = 0;
      for (const tx of dayTxs) {
        if (tx.type === 'transfer' || tx.assetTradeId !== undefined) {
          continue;
        }
        if (tx.type === 'income') {
          income += tx.amount;
        } else if (tx.type === 'expense') {
          expense += tx.amount;
        }
      }
      const isNeutral =
        firstTxDate === null || compareISODate(iso, firstTxDate) < 0;

      days.push({
        iso,
        day: d,
        income,
        expense,
        transactions: dayTxs,
        cardDues: cardDuesByDate.get(iso) ?? [],
        recurring: recurringByDate.get(iso) ?? [],
        isHoliday: isTRHoliday(iso),
        isNeutral,
      });
    }

    return { leadingBlanks, days };
  }, [selectedYM, transactions, accounts, recurringRules, firstTxDate]);

  const selectedDay = useMemo(
    () =>
      calendarData.days.find((d) => d.iso === selectedDate) ?? calendarData.days[0] ?? null,
    [calendarData.days, selectedDate],
  );

  return (
    <div className="ck-stack">
      <div className="ck-page-header">
        <div>
          <h1 className="ck-page-title">Takvim</h1>
          <p className="ck-page-subtitle">
            Günlük nakit akışı, kart son ödeme günleri, düzenli planlar ve TR resmi tatilleri
          </p>
        </div>
        <div className="ck-month-picker">
          <button
            type="button"
            className="ck-icon-btn"
            aria-label="Önceki ay"
            onClick={() => {
              const next = shiftYearMonth(selectedYM, -1);
              setSelectedYM(next);
              setSelectedDate(`${next}-01`);
            }}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <span className="ck-month-picker__label">{formatYearMonthTR(selectedYM)}</span>
          <button
            type="button"
            className="ck-icon-btn"
            aria-label="Sonraki ay"
            onClick={() => {
              const next = shiftYearMonth(selectedYM, 1);
              setSelectedYM(next);
              setSelectedDate(`${next}-01`);
            }}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      <Card>
        <div className="ck-stack">
          <div className="ck-row" style={{ gap: 'var(--space-4)' }}>
            <span className="ck-muted">
              <span className="ck-calendar-dot ck-calendar-dot--holiday" style={{ display: 'inline-block', marginRight: 6 }} />
              Resmi / Dini Tatil
            </span>
            <span className="ck-muted">
              <span className="ck-calendar-dot ck-calendar-dot--due" style={{ display: 'inline-block', marginRight: 6 }} />
              Kart Son Ödeme
            </span>
            <span className="ck-muted">
              <span className="ck-calendar-dot ck-calendar-dot--recurring" style={{ display: 'inline-block', marginRight: 6 }} />
              Düzenli Plan
            </span>
          </div>

          <div>
            <div className="ck-calendar-weekdays">
              {WEEKDAYS_TR.map((wd) => (
                <div key={wd} className="ck-calendar-weekday">
                  {wd}
                </div>
              ))}
            </div>

            <div className="ck-calendar-grid">
              {Array.from({ length: calendarData.leadingBlanks }).map((_, idx) => (
                <div key={`blank-${idx}`} className="ck-calendar-cell ck-calendar-cell--empty" />
              ))}

              {calendarData.days.map((cell) => {
                const isSelected = selectedDay?.iso === cell.iso;
                const isToday = cell.iso === today;
                const classes = [
                  'ck-calendar-cell',
                  isSelected ? 'ck-calendar-cell--selected' : '',
                  isToday ? 'ck-calendar-cell--today' : '',
                  cell.isNeutral ? 'ck-calendar-cell--neutral' : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    className={classes}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedDate(cell.iso)}
                  >
                    <div className="ck-calendar-cell__top">
                      <span className="ck-calendar-cell__day num">{cell.day}</span>
                      <div className="ck-calendar-cell__dots">
                        {cell.isHoliday && (
                          <span
                            className="ck-calendar-dot ck-calendar-dot--holiday"
                            title="Resmi / Dini Tatil"
                          />
                        )}
                        {cell.cardDues.length > 0 && (
                          <span
                            className="ck-calendar-dot ck-calendar-dot--due"
                            title="Kart Son Ödeme"
                          />
                        )}
                        {cell.recurring.length > 0 && (
                          <span
                            className="ck-calendar-dot ck-calendar-dot--recurring"
                            title="Düzenli Plan"
                          />
                        )}
                      </div>
                    </div>

                    <div className="ck-calendar-cell__amounts num privacy-blur">
                      {cell.income > 0 && (
                        <span className="ck-amount--income">+{formatCompactTL(cell.income)}</span>
                      )}
                      {cell.expense > 0 && (
                        <span className="ck-amount--expense">-{formatCompactTL(cell.expense)}</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Card>

      {selectedDay && (
        <Card
          title={`Gün Detayı — ${selectedDay.iso}`}
          action={
            selectedDay.isHoliday ? <Badge tone="warning">Resmi / Dini Tatil</Badge> : undefined
          }
        >
          <div className="ck-stack">
            <div className="ck-kv-grid">
              <div className="ck-kv">
                <span className="ck-kv__label">Günlük Gelir</span>
                <span className="ck-kv__value ck-amount--income num privacy-blur">
                  {formatTRY(selectedDay.income)}
                </span>
              </div>
              <div className="ck-kv">
                <span className="ck-kv__label">Günlük Gider</span>
                <span className="ck-kv__value ck-amount--expense num privacy-blur">
                  {formatTRY(selectedDay.expense)}
                </span>
              </div>
            </div>

            {selectedDay.cardDues.length > 0 && (
              <div className="ck-list">
                {selectedDay.cardDues.map((due, idx) => (
                  <div key={`due-${idx}`} className="ck-list-item">
                    <div className="ck-list-item__main">
                      <span className="ck-list-item__title">{due.cardName} Son Ödeme Günü</span>
                    </div>
                    <div className="ck-list-item__right">
                      <Badge tone="warning">
                        <CreditCard size={12} />
                        <span>Ekstre</span>
                      </Badge>
                      <span className="ck-amount ck-amount--expense num privacy-blur">
                        {formatTRY(due.amount)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {selectedDay.recurring.length > 0 && (
              <div className="ck-list">
                {selectedDay.recurring.map(({ rule, netAmount }) => (
                  <div key={`rec-${rule.id}`} className="ck-list-item">
                    <div className="ck-list-item__main">
                      <span className="ck-list-item__title">{rule.name}</span>
                      <span className="ck-list-item__meta">
                        Düzenli {rule.kind === 'income' ? 'Gelir' : 'Gider'}
                      </span>
                    </div>
                    <div className="ck-list-item__right">
                      <Badge tone="brand">Plan</Badge>
                      <span className={`ck-amount ck-amount--${rule.kind} num privacy-blur`}>
                        {formatTRY(netAmount)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {selectedDay.transactions.length > 0 ? (
              <div className="ck-list">
                {selectedDay.transactions.map((tx) => {
                  const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                  const acc = accountMap.get(tx.accountId);
                  return (
                    <div key={tx.id} className="ck-list-item">
                      <div className="ck-list-item__main">
                        <span className="ck-list-item__title">
                          {tx.payee || cat?.name || (tx.type === 'transfer' ? 'Transfer' : 'İşlem')}
                        </span>
                        <span className="ck-list-item__meta">
                          {acc?.name ?? ''}
                          {cat ? ` · ${cat.name}` : ''}
                        </span>
                      </div>
                      <span className={`ck-amount ck-amount--${tx.type} num privacy-blur`}>
                        {formatTRY(tx.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              selectedDay.cardDues.length === 0 &&
              selectedDay.recurring.length === 0 && (
                <EmptyState
                  icon={<CalendarIcon size={22} />}
                  title="Bu gün için kayıt yok"
                  description="Seçili tarihte herhangi bir işlem, kart vadesi veya düzenli ödeme bulunmuyor."
                />
              )
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
