import {
  compareISODate,
  daysInMonth,
  formatISODate,
  getYearMonth,
  parseISODate,
} from '../core/dates';
import { calculateCashback } from '../core/money';
import type { ISODate, Money, RecurringRule, YearMonth } from '../core/types';

export interface ScheduledOccurrence {
  ruleId: string;
  period: YearMonth;
  date: ISODate;
  grossAmount: Money;
  cashbackAmount: Money;
  netAmount: Money;
}

const YEAR_MONTH_RE = /^(\d{4})-(\d{2})$/;
const DEFAULT_MAX_MONTHS = 60;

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

function nextYearMonth(year: number, month: number): { year: number; month: number } {
  if (month === 12) {
    return { year: year + 1, month: 1 };
  }
  return { year, month: month + 1 };
}

function occurrenceDateForMonth(year: number, month: number, dayOfMonth: number): ISODate {
  const clampedDay = Math.min(Math.max(1, dayOfMonth), daysInMonth(year, month));
  return formatISODate(year, month, clampedDay);
}

export function getDueOccurrences(
  rule: RecurringRule,
  upToDate: ISODate,
  maxMonths: number = DEFAULT_MAX_MONTHS,
): ScheduledOccurrence[] {
  if (!rule.active || maxMonths <= 0) {
    return [];
  }

  let cursor: { year: number; month: number };

  if (rule.lastPostedPeriod !== undefined) {
    const parsed = parseYearMonth(rule.lastPostedPeriod);
    cursor = nextYearMonth(parsed.year, parsed.month);
  } else {
    const start = parseISODate(rule.startDate);
    const firstCandidate = occurrenceDateForMonth(start.year, start.month, rule.dayOfMonth);
    if (compareISODate(firstCandidate, rule.startDate) < 0) {
      cursor = nextYearMonth(start.year, start.month);
    } else {
      cursor = { year: start.year, month: start.month };
    }
  }

  const occurrences: ScheduledOccurrence[] = [];

  for (let i = 0; i < maxMonths; i += 1) {
    const date = occurrenceDateForMonth(cursor.year, cursor.month, rule.dayOfMonth);
    if (compareISODate(date, upToDate) > 0) {
      break;
    }

    const cashbackAmount =
      rule.kind === 'expense' ? calculateCashback(rule.amount, rule.cashback, date) : 0;
    const netAmount = rule.amount - cashbackAmount;

    occurrences.push({
      ruleId: rule.id,
      period: getYearMonth(date),
      date,
      grossAmount: rule.amount,
      cashbackAmount,
      netAmount,
    });

    cursor = nextYearMonth(cursor.year, cursor.month);
  }

  return occurrences;
}
