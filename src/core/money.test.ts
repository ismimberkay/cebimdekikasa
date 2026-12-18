import { describe, expect, it } from 'vitest';
import {
  calculateCashback,
  formatTRY,
  fromKurus,
  parseTRAmount,
  splitInstallments,
  toKurus,
} from './money';

describe('parseTRAmount', () => {
  it('parses Turkish thousands and decimal formats', () => {
    expect(parseTRAmount('0.125')).toBe(0.125);
    expect(parseTRAmount('1.500')).toBe(1500);
    expect(parseTRAmount('12.50')).toBe(12.5);
    expect(parseTRAmount('12,50')).toBe(12.5);
    expect(parseTRAmount('1.234.567')).toBe(1234567);
    expect(parseTRAmount('1.500,75')).toBe(1500.75);
    expect(parseTRAmount('1.234.567,89')).toBe(1234567.89);
    expect(parseTRAmount(',50')).toBe(0.5);
    expect(parseTRAmount('42')).toBe(42);
    expect(parseTRAmount('12.3456')).toBe(12.3456);
  });

  it('strips currency symbols, TL suffix/prefix, spaces and NBSP', () => {
    expect(parseTRAmount('₺1.500,75')).toBe(1500.75);
    expect(parseTRAmount(' 1.500,75 ₺ ')).toBe(1500.75);
    expect(parseTRAmount('1.500,75\u00A0₺')).toBe(1500.75);
    expect(parseTRAmount('TL 250,50')).toBe(250.5);
    expect(parseTRAmount('250,50 tl')).toBe(250.5);
    expect(parseTRAmount('+1.250,00')).toBe(1250);
  });

  it('handles negative values, zero, and numeric inputs', () => {
    expect(parseTRAmount('-1.500,75')).toBe(-1500.75);
    expect(parseTRAmount('-0')).toBe(0);
    expect(Object.is(parseTRAmount('-0'), -0)).toBe(false);
    expect(parseTRAmount(123.45)).toBe(123.45);
    expect(parseTRAmount(0)).toBe(0);
    expect(parseTRAmount(Number.NaN)).toBeNaN();
    expect(parseTRAmount(Number.POSITIVE_INFINITY)).toBeNaN();
  });

  it('returns NaN for invalid or ambiguous strings', () => {
    expect(parseTRAmount('1,234.56')).toBeNaN();
    expect(parseTRAmount('1.2.3')).toBeNaN();
    expect(parseTRAmount('1,2,3')).toBeNaN();
    expect(parseTRAmount('1.500,25,10')).toBeNaN();
    expect(parseTRAmount('12.34,56')).toBeNaN();
    expect(parseTRAmount('12,')).toBeNaN();
    expect(parseTRAmount('12.')).toBeNaN();
    expect(parseTRAmount('.5')).toBeNaN();
    expect(parseTRAmount('')).toBeNaN();
    expect(parseTRAmount('   \u00A0  ')).toBeNaN();
    expect(parseTRAmount('₺')).toBeNaN();
    expect(parseTRAmount('-')).toBeNaN();
    expect(parseTRAmount('abc')).toBeNaN();
    expect(parseTRAmount('12a,50')).toBeNaN();
    expect(parseTRAmount(null as unknown as string)).toBeNaN();
  });
});

describe('toKurus and fromKurus', () => {
  it('converts between TL and kurus with rounding', () => {
    expect(toKurus(19.99)).toBe(1999);
    expect(toKurus(1.005)).toBe(101);
    expect(toKurus(-0.005)).toBe(-1);
    expect(toKurus(10.005)).toBe(1001);
    expect(toKurus(10.004)).toBe(1000);
    expect(toKurus(-25.5)).toBe(-2550);
    expect(Object.is(toKurus(-0), 0)).toBe(true);
    expect(toKurus(Number.NaN)).toBeNaN();
    expect(toKurus(Number.POSITIVE_INFINITY)).toBeNaN();

    expect(fromKurus(1999)).toBe(19.99);
    expect(fromKurus(0)).toBe(0);
    expect(fromKurus(-2550)).toBe(-25.5);
  });
});

describe('formatTRY', () => {
  it('formats kurus as tr-TR TRY currency string', () => {
    const formatted = formatTRY(150075);
    expect(formatted).toContain('₺');
    expect(formatted).toContain('1.500,75');

    const zero = formatTRY(0);
    expect(zero).toContain('0,00');

    const negative = formatTRY(-25050);
    expect(negative).toContain('-');
    expect(negative).toContain('250,50');

    const negativeZero = formatTRY(-0);
    expect(negativeZero).not.toContain('-');
    expect(negativeZero).toContain('0,00');
  });
});

describe('splitInstallments', () => {
  it('places remainder kurus on the first installment and preserves total', () => {
    const parts = splitInstallments(10000, 3);
    expect(parts).toEqual([3334, 3333, 3333]);
    expect(parts.reduce((acc, v) => acc + v, 0)).toBe(10000);

    const exact = splitInstallments(12000, 4);
    expect(exact).toEqual([3000, 3000, 3000, 3000]);

    const single = splitInstallments(555, 1);
    expect(single).toEqual([555]);

    const twoRemainder = splitInstallments(10001, 3);
    expect(twoRemainder).toEqual([3335, 3333, 3333]);
    expect(twoRemainder.reduce((acc, v) => acc + v, 0)).toBe(10001);
  });

  it('throws RangeError for invalid count or non-integer total', () => {
    expect(() => splitInstallments(10000, 0)).toThrow(RangeError);
    expect(() => splitInstallments(10000, -2)).toThrow(RangeError);
    expect(() => splitInstallments(10000, 1.5)).toThrow(RangeError);
    expect(() => splitInstallments(100.5, 3)).toThrow(RangeError);
  });
});

describe('calculateCashback', () => {
  it('calculates percentage and fixed cashback', () => {
    expect(calculateCashback(10000, { type: 'percent', value: 10 })).toBe(1000);
    expect(calculateCashback(3333, { type: 'percent', value: 10 })).toBe(333);
    expect(calculateCashback(10000, { type: 'fixed', value: 2500 })).toBe(2500);
  });

  it('caps cashback at transaction amount', () => {
    expect(calculateCashback(1000, { type: 'fixed', value: 2500 })).toBe(1000);
    expect(calculateCashback(1000, { type: 'percent', value: 150 })).toBe(1000);
  });

  it('respects until boundary date', () => {
    const config = { type: 'percent' as const, value: 50, until: '2025-06-30' };
    expect(calculateCashback(2000, config, '2025-06-30')).toBe(1000);
    expect(calculateCashback(2000, config, '2025-07-01')).toBe(0);
  });

  it('returns 0 for missing config, non-positive amount, or non-positive/invalid value', () => {
    expect(calculateCashback(1000, undefined)).toBe(0);
    expect(calculateCashback(0, { type: 'fixed', value: 100 })).toBe(0);
    expect(calculateCashback(-500, { type: 'percent', value: 10 })).toBe(0);
    expect(calculateCashback(1000, { type: 'percent', value: 0 })).toBe(0);
    expect(calculateCashback(1000, { type: 'fixed', value: -50 })).toBe(0);
    expect(calculateCashback(1000, { type: 'percent', value: Number.NaN })).toBe(0);
    expect(calculateCashback(Number.NaN, { type: 'percent', value: 10 })).toBe(0);
    expect(calculateCashback(Number.POSITIVE_INFINITY, { type: 'fixed', value: 100 })).toBe(0);
  });
});
