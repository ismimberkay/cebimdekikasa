import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonthsClamped,
  compareISODate,
  daysInMonth,
  formatISODate,
  getYearMonth,
  isTRHoliday,
  isValidISODate,
  isWeekend,
  nextBusinessDay,
  parseISODate,
} from './dates';

describe('daysInMonth and isValidISODate', () => {
  it('handles leap years and non-leap years correctly', () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2025, 2)).toBe(28);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2025, 4)).toBe(30);
    expect(daysInMonth(2025, 1)).toBe(31);

    expect(isValidISODate('2024-02-29')).toBe(true);
    expect(isValidISODate('2028-02-29')).toBe(true);
    expect(isValidISODate('2025-02-29')).toBe(false);
    expect(isValidISODate('2026-02-29')).toBe(false);
    expect(isValidISODate('2025-04-31')).toBe(false);
    expect(isValidISODate('2025-13-01')).toBe(false);
    expect(isValidISODate('2025-00-10')).toBe(false);
    expect(isValidISODate('2025-1-01')).toBe(false);
    expect(isValidISODate('not-a-date')).toBe(false);
  });

  it('throws RangeError for invalid daysInMonth inputs', () => {
    expect(() => daysInMonth(2025, 0)).toThrow(RangeError);
    expect(() => daysInMonth(2025, 13)).toThrow(RangeError);
    expect(() => daysInMonth(2025.5, 5)).toThrow(RangeError);
  });
});

describe('parseISODate, formatISODate, compareISODate, getYearMonth', () => {
  it('parses, formats, compares and extracts year-month', () => {
    expect(parseISODate('2025-03-15')).toEqual({ year: 2025, month: 3, day: 15 });
    expect(formatISODate(2025, 3, 5)).toBe('2025-03-05');
    expect(compareISODate('2025-01-01', '2025-01-02')).toBe(-1);
    expect(compareISODate('2025-01-02', '2025-01-01')).toBe(1);
    expect(compareISODate('2025-01-01', '2025-01-01')).toBe(0);
    expect(getYearMonth('2025-11-30')).toBe('2025-11');
  });

  it('throws RangeError on invalid dates', () => {
    expect(() => parseISODate('2025-02-29')).toThrow(RangeError);
    expect(() => formatISODate(2025, 2, 29)).toThrow(RangeError);
    expect(() => formatISODate(2025, 1.5, 10)).toThrow(RangeError);
    expect(() => compareISODate('bad', '2025-01-01')).toThrow(RangeError);
    expect(() => getYearMonth('2025-13-01')).toThrow(RangeError);
  });
});

describe('addMonthsClamped', () => {
  it('clamps end-of-month dates across February and 30/31-day months', () => {
    expect(addMonthsClamped('2025-01-31', 1)).toBe('2025-02-28');
    expect(addMonthsClamped('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonthsClamped('2025-01-31', 2)).toBe('2025-03-31');
    expect(addMonthsClamped('2025-01-31', 3)).toBe('2025-04-30');
    expect(addMonthsClamped('2025-03-31', -1)).toBe('2025-02-28');
    expect(addMonthsClamped('2025-01-15', -1)).toBe('2024-12-15');
    expect(addMonthsClamped('2025-11-30', 2)).toBe('2026-01-30');
  });

  it('throws RangeError for non-integer months', () => {
    expect(() => addMonthsClamped('2025-01-31', 1.5)).toThrow(RangeError);
  });
});

describe('addDays', () => {
  it('adds and subtracts days across month and year boundaries', () => {
    expect(addDays('2025-01-31', 1)).toBe('2025-02-01');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2025-12-31', 1)).toBe('2026-01-01');
    expect(addDays('2025-01-01', -1)).toBe('2024-12-31');
    expect(addDays('2025-06-15', 0)).toBe('2025-06-15');
  });

  it('throws RangeError for non-integer days', () => {
    expect(() => addDays('2025-01-01', 0.5)).toThrow(RangeError);
  });
});

describe('isWeekend and isTRHoliday', () => {
  it('identifies weekends accurately', () => {
    expect(isWeekend('2025-06-06')).toBe(false);
    expect(isWeekend('2025-06-07')).toBe(true);
    expect(isWeekend('2025-06-08')).toBe(true);
    expect(isWeekend('2025-06-09')).toBe(false);
  });

  it('identifies fixed TR public holidays', () => {
    expect(isTRHoliday('2025-01-01')).toBe(true);
    expect(isTRHoliday('2025-04-23')).toBe(true);
    expect(isTRHoliday('2025-05-01')).toBe(true);
    expect(isTRHoliday('2025-05-19')).toBe(true);
    expect(isTRHoliday('2025-07-15')).toBe(true);
    expect(isTRHoliday('2025-08-30')).toBe(true);
    expect(isTRHoliday('2025-10-29')).toBe(true);
    expect(isTRHoliday('2025-06-10')).toBe(false);
  });

  it('identifies religious holidays across 2025-2030 and custom holidays', () => {
    expect(isTRHoliday('2025-03-30')).toBe(true);
    expect(isTRHoliday('2025-06-09')).toBe(true);
    expect(isTRHoliday('2026-03-20')).toBe(true);
    expect(isTRHoliday('2026-05-27')).toBe(true);
    expect(isTRHoliday('2027-03-09')).toBe(true);
    expect(isTRHoliday('2027-05-16')).toBe(true);
    expect(isTRHoliday('2028-02-26')).toBe(true);
    expect(isTRHoliday('2028-05-05')).toBe(true);
    expect(isTRHoliday('2029-02-14')).toBe(true);
    expect(isTRHoliday('2029-04-24')).toBe(true);
    expect(isTRHoliday('2030-02-04')).toBe(true);
    expect(isTRHoliday('2030-04-16')).toBe(true);

    const custom = new Set(['2025-11-11']);
    expect(isTRHoliday('2025-11-11', custom)).toBe(true);
    expect(isTRHoliday('2025-11-12', custom)).toBe(false);
    expect(() => isTRHoliday('invalid')).toThrow(RangeError);
  });
});

describe('nextBusinessDay', () => {
  it('returns same date for regular business days', () => {
    expect(nextBusinessDay('2025-06-10')).toBe('2025-06-10');
  });

  it('shifts weekends and consecutive holidays to the next business day', () => {
    expect(nextBusinessDay('2025-06-14')).toBe('2025-06-16');
    expect(nextBusinessDay('2025-06-15')).toBe('2025-06-16');
    expect(nextBusinessDay('2025-06-06')).toBe('2025-06-10');
    expect(nextBusinessDay('2026-03-20')).toBe('2026-03-23');
    expect(nextBusinessDay('2025-08-30')).toBe('2025-09-01');
  });

  it('respects custom holidays in consecutive shifts', () => {
    const custom = new Set(['2025-06-16']);
    expect(nextBusinessDay('2025-06-14', custom)).toBe('2025-06-17');
  });
});
