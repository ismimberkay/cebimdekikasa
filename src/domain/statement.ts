import {
  addDays,
  compareISODate,
  daysInMonth,
  formatISODate,
  nextBusinessDay,
} from '../core/dates';
import type { Account, ISODate, Money, Transaction, YearMonth } from '../core/types';
import { calculateAccountBalance } from './ledger';

export interface CardStatement {
  accountId: string;
  yearMonth: YearMonth;
  periodStart: ISODate;
  periodEnd: ISODate;
  dueDate: ISODate;
  previousBalance: Money;
  periodExpenses: Money;
  periodPayments: Money;
  statementDebt: Money;
  totalDebt: Money;
  availableLimit: Money;
}

const YEAR_MONTH_RE = /^(\d{4})-(\d{2})$/;

function parseYearMonth(yearMonth: YearMonth): { year: number; month: number } {
  const match = YEAR_MONTH_RE.exec(yearMonth);
  if (!match) {
    throw new RangeError(`Invalid yearMonth: ${yearMonth}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new RangeError(`Invalid yearMonth month: ${yearMonth}`);
  }
  return { year, month };
}

function clampedDateForMonth(year: number, month: number, day: number): ISODate {
  const clamped = Math.min(Math.max(1, day), daysInMonth(year, month));
  return formatISODate(year, month, clamped);
}

export function getCardStatement(
  cardAccount: Account,
  transactions: readonly Transaction[],
  yearMonth: YearMonth,
  holidays?: ReadonlySet<ISODate>,
): CardStatement {
  if (cardAccount.type !== 'credit' || !cardAccount.credit) {
    throw new Error(`Account ${cardAccount.id} is not a configured credit card account`);
  }

  const { year, month } = parseYearMonth(yearMonth);
  const { limit, cutoffDay, dueOffsetDays } = cardAccount.credit;

  const periodEnd = clampedDateForMonth(year, month, cutoffDay);
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevCutoff = clampedDateForMonth(prevYear, prevMonth, cutoffDay);
  const periodStart = addDays(prevCutoff, 1);

  const rawDueDate = addDays(periodEnd, dueOffsetDays);
  const dueDate = nextBusinessDay(rawDueDate, holidays);

  const rawPreviousBalance = -calculateAccountBalance(cardAccount, transactions, prevCutoff);
  const previousBalance = rawPreviousBalance === 0 ? 0 : rawPreviousBalance;

  let periodExpenses = 0;
  let periodPayments = 0;

  for (const tx of transactions) {
    if (tx.deletedAt !== undefined) {
      continue;
    }
    if (compareISODate(tx.date, periodStart) < 0 || compareISODate(tx.date, periodEnd) > 0) {
      continue;
    }

    if (tx.type === 'expense' && tx.accountId === cardAccount.id) {
      periodExpenses += tx.amount;
    } else if (tx.type === 'transfer') {
      if (tx.accountId === cardAccount.id) {
        periodExpenses += tx.amount;
      }
      if (tx.toAccountId === cardAccount.id) {
        periodPayments += tx.amount;
      }
    } else if (tx.type === 'income' && tx.accountId === cardAccount.id) {
      periodPayments += tx.amount;
    }
  }

  const statementDebt = Math.max(0, previousBalance + periodExpenses - periodPayments);
  const totalDebt = Math.max(0, -calculateAccountBalance(cardAccount, transactions));
  const availableLimit = Math.max(0, limit - totalDebt);

  return {
    accountId: cardAccount.id,
    yearMonth,
    periodStart,
    periodEnd,
    dueDate,
    previousBalance,
    periodExpenses,
    periodPayments,
    statementDebt,
    totalDebt,
    availableLimit,
  };
}
