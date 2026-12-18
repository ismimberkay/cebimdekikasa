import { describe, expect, it } from 'vitest';
import {
  isValidCardExpiry,
  maskCardExpiry,
  maskDecimalQty,
  maskDigits,
  maskMoneyTyping,
  maskPercentTyping,
} from './formatMasks';

describe('maskCardExpiry & isValidCardExpiry', () => {
  it('auto-inserts slash after 2 digits and strips non-digits', () => {
    expect(maskCardExpiry('')).toBe('');
    expect(maskCardExpiry('1')).toBe('1');
    expect(maskCardExpiry('11')).toBe('11');
    expect(maskCardExpiry('111')).toBe('11/1');
    expect(maskCardExpiry('1111')).toBe('11/11');
    expect(maskCardExpiry('0829')).toBe('08/29');
    expect(maskCardExpiry('08/29')).toBe('08/29');
    expect(maskCardExpiry('ab08-cd29ef99')).toBe('08/29');
  });

  it('validates MM/YY strictly with month 01-12', () => {
    expect(isValidCardExpiry('01/25')).toBe(true);
    expect(isValidCardExpiry('11/11')).toBe(true);
    expect(isValidCardExpiry('12/29')).toBe(true);
    expect(isValidCardExpiry('08/29')).toBe(true);

    expect(isValidCardExpiry('1111')).toBe(false);
    expect(isValidCardExpiry('13/28')).toBe(false);
    expect(isValidCardExpiry('00/28')).toBe(false);
    expect(isValidCardExpiry('8/29')).toBe(false);
    expect(isValidCardExpiry('08/2')).toBe(false);
    expect(isValidCardExpiry('')).toBe(false);
  });
});

describe('maskDigits', () => {
  it('keeps only numeric digits truncated to maxLength', () => {
    expect(maskDigits('ab12cd3456', 4)).toBe('1234');
    expect(maskDigits('3199', 2)).toBe('31');
    expect(maskDigits('-15e2', 2)).toBe('15');
    expect(maskDigits('abc', 4)).toBe('');
    expect(maskDigits('123', 0)).toBe('');
  });
});

describe('maskMoneyTyping', () => {
  it('allows only digits, dots, single comma and max 2 fractional digits', () => {
    expect(maskMoneyTyping('1.500')).toBe('1.500');
    expect(maskMoneyTyping('1.500,75')).toBe('1.500,75');
    expect(maskMoneyTyping('12,5099')).toBe('12,50');
    expect(maskMoneyTyping('12,,5,0')).toBe('12,50');
    expect(maskMoneyTyping('12,5.9')).toBe('12,59');
    expect(maskMoneyTyping('1..500')).toBe('1.500');
    expect(maskMoneyTyping('-100+e5abc')).toBe('1005');
    expect(maskMoneyTyping('abc')).toBe('');
  });
});

describe('maskDecimalQty & maskPercentTyping', () => {
  it('normalizes comma to dot, limits decimal places, and strips invalid characters', () => {
    expect(maskDecimalQty('2,5')).toBe('2.5');
    expect(maskDecimalQty('0.123456789')).toBe('0.12345678');
    expect(maskDecimalQty('1.2.3', 4)).toBe('1.23');
    expect(maskDecimalQty(',5')).toBe('0.5');
    expect(maskDecimalQty('-12e3abc')).toBe('123');
    expect(maskDecimalQty('2.5', 0)).toBe('2');
  });

  it('caps percentages at 2 decimal places', () => {
    expect(maskPercentTyping('50')).toBe('50');
    expect(maskPercentTyping('12,5')).toBe('12.5');
    expect(maskPercentTyping('12,567')).toBe('12.56');
    expect(maskPercentTyping('-10e2%')).toBe('102');
  });
});
