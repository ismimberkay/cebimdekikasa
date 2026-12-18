import { describe, it, expect, beforeAll } from 'vitest';
import { loadMain } from './helpers.mjs';

let parseTRAmount, parseCurrencyInput;
const fmt = (n) => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n);

beforeAll(() => {
  ({ parseTRAmount, parseCurrencyInput } = loadMain());
});

describe('K3 parseTRAmount', () => {
  it.each([
    ['1.500', 1500],
    ['12.50', 12.5],
    ['12,50', 12.5],
    ['12.5', 12.5],
    ['1.234.567', 1234567],
    ['1.500,75', 1500.75],
    ['0,5', 0.5],
    ['1,5', 1.5],
    ['1500', 1500],
    ['1500.75', 1500.75],
    ['1.234,5', 1234.5],
    ['1.000.000,00', 1000000],
    ['₺ 2.000', 2000],
    ['2.000 TL', 2000],
    ['  1.500  ', 1500],
    ['.5', 0.5],
    ['5,', 5],
    ['999.999.999.999,99', 999999999999.99],
    ['100000000000000000000', 1e20]
  ])('%j -> %d', (input, expected) => {
    expect(parseTRAmount(input)).toBe(expected);
  });

  it.each([[''], ['abc'], ['.'], [','], ['₺'], [null], [undefined]])('%j -> NaN', (input) => {
    expect(parseTRAmount(input)).toBeNaN();
  });

  it('number above Number.MAX_VALUE -> NaN (Infinity rejected)', () => {
    expect(parseTRAmount('9'.repeat(400))).toBeNaN();
  });

  it('accepts number type input', () => {
    expect(parseTRAmount(1500)).toBe(1500);
    expect(parseTRAmount(12.5)).toBe(12.5);
  });

  it('characterization: "-5" -> 5 (minus sign silently dropped)', () => {
    expect(parseTRAmount('-5')).toBe(5);
  });

  it('characterization: "1.5.0" -> 15 (malformed input accepted)', () => {
    expect(parseTRAmount('1.5.0')).toBe(15);
  });

  it('characterization: "0.125" -> 125 (3-digit group rule)', () => {
    expect(parseTRAmount('0.125')).toBe(125);
  });

  it('characterization: English "1,234.56" -> 1.23456 (not 1234.56)', () => {
    expect(parseTRAmount('1,234.56')).toBe(1.23456);
  });
});

describe('K3 parseCurrencyInput', () => {
  it.each([
    ['', 0],
    [null, 0],
    [undefined, 0],
    ['abc', 0],
    ['1.500', 1500],
    ['12.50', 12.5],
    ['12,50', 12.5],
    ['1.500,75', 1500.75],
    ['0,5', 0.5],
    ['9'.repeat(400), 0]
  ])('%j -> %d', (input, expected) => {
    expect(parseCurrencyInput(input)).toBe(expected);
  });
});

describe('K3 round-trip format(tr-TR) -> parse', () => {
  const fixed = [0.01, 0.5, 1, 12.5, 99.99, 999, 1000, 1500, 1500.75, 12345.67, 100000.1, 1234567.89, 999999999.99];

  it.each(fixed)('%d', (n) => {
    expect(parseTRAmount(fmt(n))).toBe(n);
  });

  it('500 random values with up to 2 decimals', () => {
    let seed = 42;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const failures = [];
    for (let i = 0; i < 500; i++) {
      const n = Math.round(rnd() * 10 ** (1 + Math.floor(rnd() * 9))) / 100;
      const got = parseTRAmount(fmt(n));
      if (got !== n) failures.push({ n, formatted: fmt(n), got });
    }
    expect(failures).toEqual([]);
  });

  it('format is idempotent (blur twice keeps value)', () => {
    for (const raw of ['1.500', '12.50', '12,50', '1.234.567', '1.500,75', '0,5']) {
      const once = fmt(parseTRAmount(raw));
      const twice = fmt(parseTRAmount(once));
      expect(twice).toBe(once);
    }
  });
});
