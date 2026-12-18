import { TR_FIXED_HOLIDAYS, TR_RELIGIOUS_HOLIDAYS } from './trHolidays';
import type { ISODate, YearMonth } from './types';

export interface DateParts {
  year: number;
  month: number;
  day: number;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function daysInMonth(year: number, month: number): number {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`Invalid year/month: ${year}-${month}`);
  }
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isValidISODate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) {
    return false;
  }
  const maxDay = daysInMonth(year, month);
  return day >= 1 && day <= maxDay;
}

export function parseISODate(iso: ISODate): DateParts {
  if (!isValidISODate(iso)) {
    throw new RangeError(`Invalid ISO date: ${iso}`);
  }
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  return { year, month, day };
}

export function formatISODate(year: number, month: number, day: number): ISODate {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    throw new RangeError(`Invalid date parts: ${year}-${month}-${day}`);
  }
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new RangeError(`Date out of range: ${year}-${month}-${day}`);
  }
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function compareISODate(a: ISODate, b: ISODate): -1 | 0 | 1 {
  if (!isValidISODate(a) || !isValidISODate(b)) {
    throw new RangeError(`Invalid ISO date comparison: ${a} vs ${b}`);
  }
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

export function addMonthsClamped(iso: ISODate, months: number): ISODate {
  if (!Number.isInteger(months)) {
    throw new RangeError(`Months must be an integer: ${months}`);
  }
  const { year, month, day } = parseISODate(iso);
  const totalMonths = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (((totalMonths % 12) + 12) % 12) + 1;
  const clampedDay = Math.min(day, daysInMonth(targetYear, targetMonth));
  return formatISODate(targetYear, targetMonth, clampedDay);
}

export function addDays(iso: ISODate, days: number): ISODate {
  if (!Number.isInteger(days)) {
    throw new RangeError(`Days must be an integer: ${days}`);
  }
  const { year, month, day } = parseISODate(iso);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  return formatISODate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function getYearMonth(iso: ISODate): YearMonth {
  if (!isValidISODate(iso)) {
    throw new RangeError(`Invalid ISO date: ${iso}`);
  }
  return iso.slice(0, 7);
}

export function isWeekend(iso: ISODate): boolean {
  const { year, month, day } = parseISODate(iso);
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return dow === 0 || dow === 6;
}

export function isTRHoliday(iso: ISODate, customHolidays?: ReadonlySet<ISODate>): boolean {
  if (!isValidISODate(iso)) {
    throw new RangeError(`Invalid ISO date: ${iso}`);
  }
  if (customHolidays?.has(iso)) {
    return true;
  }
  const monthDay = iso.slice(5, 10);
  if (TR_FIXED_HOLIDAYS.has(monthDay)) {
    return true;
  }
  return TR_RELIGIOUS_HOLIDAYS.has(iso);
}

export function nextBusinessDay(iso: ISODate, customHolidays?: ReadonlySet<ISODate>): ISODate {
  let current = iso;
  while (isWeekend(current) || isTRHoliday(current, customHolidays)) {
    current = addDays(current, 1);
  }
  return current;
}
