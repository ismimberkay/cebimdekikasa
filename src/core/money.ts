import { compareISODate } from './dates';
import type { CashbackConfig, ISODate, Money } from './types';

const tryFormatter = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const THOUSANDS_GROUPED_RE = /^\d{1,3}(\.\d{3})+$/;
const THOUSANDS_SINGLE_DOT_RE = /^[1-9]\d{0,2}\.\d{3}$/;
const ZERO_DECIMAL_RE = /^0\.\d+$/;
const PLAIN_DECIMAL_RE = /^\d+\.\d+$/;
const DIGITS_ONLY_RE = /^\d+$/;

export function parseTRAmount(raw: string | number): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : Number.NaN;
  }
  if (typeof raw !== 'string') {
    return Number.NaN;
  }

  let cleaned = raw
    .replace(/[\s\u00A0]/g, '')
    .replace(/₺/g, '')
    .replace(/tl$/i, '')
    .replace(/^tl/i, '');

  if (cleaned.length === 0) {
    return Number.NaN;
  }

  let sign = 1;
  if (cleaned.startsWith('-')) {
    sign = -1;
    cleaned = cleaned.slice(1);
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1);
  }

  if (cleaned.length === 0 || /[^0-9.,]/.test(cleaned)) {
    return Number.NaN;
  }

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  let normalized: string;

  if (hasComma && hasDot) {
    const commaCount = cleaned.split(',').length - 1;
    if (commaCount > 1) {
      return Number.NaN;
    }
    const commaIdx = cleaned.indexOf(',');
    const lastDotIdx = cleaned.lastIndexOf('.');
    if (lastDotIdx > commaIdx) {
      return Number.NaN;
    }
    const intPart = cleaned.slice(0, commaIdx);
    const decPart = cleaned.slice(commaIdx + 1);
    if (!THOUSANDS_GROUPED_RE.test(intPart) || !DIGITS_ONLY_RE.test(decPart)) {
      return Number.NaN;
    }
    normalized = `${intPart.replace(/\./g, '')}.${decPart}`;
  } else if (hasComma) {
    const commaCount = cleaned.split(',').length - 1;
    if (commaCount > 1) {
      return Number.NaN;
    }
    const [intPart, decPart] = cleaned.split(',');
    if (intPart === undefined || decPart === undefined || !DIGITS_ONLY_RE.test(decPart)) {
      return Number.NaN;
    }
    if (intPart.length > 0 && !DIGITS_ONLY_RE.test(intPart)) {
      return Number.NaN;
    }
    normalized = `${intPart.length === 0 ? '0' : intPart}.${decPart}`;
  } else if (hasDot) {
    const dotCount = cleaned.split('.').length - 1;
    if (dotCount > 1) {
      if (!THOUSANDS_GROUPED_RE.test(cleaned)) {
        return Number.NaN;
      }
      normalized = cleaned.replace(/\./g, '');
    } else if (ZERO_DECIMAL_RE.test(cleaned)) {
      normalized = cleaned;
    } else if (THOUSANDS_SINGLE_DOT_RE.test(cleaned)) {
      normalized = cleaned.replace('.', '');
    } else if (PLAIN_DECIMAL_RE.test(cleaned)) {
      normalized = cleaned;
    } else {
      return Number.NaN;
    }
  } else {
    if (!DIGITS_ONLY_RE.test(cleaned)) {
      return Number.NaN;
    }
    normalized = cleaned;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return Number.NaN;
  }
  const result = sign * parsed;
  return result === 0 ? 0 : result;
}

export function toKurus(tl: number): Money {
  if (!Number.isFinite(tl)) {
    return Number.NaN;
  }
  const res = Math.sign(tl) * Math.round(Math.abs(tl) * 100 + 1e-9);
  return res === 0 ? 0 : res;
}

export function fromKurus(kurus: Money): number {
  const val = kurus / 100;
  return val === 0 ? 0 : val;
}

export function formatTRY(kurus: Money): string {
  const normalized = kurus === 0 ? 0 : kurus;
  return tryFormatter.format(fromKurus(normalized));
}

export function splitInstallments(totalKurus: Money, count: number): Money[] {
  if (!Number.isInteger(totalKurus)) {
    throw new RangeError(`Total amount must be an integer kurus value: ${totalKurus}`);
  }
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`Installment count must be a positive integer: ${count}`);
  }
  const base = Math.trunc(totalKurus / count);
  const remainder = totalKurus - base * count;
  const result: Money[] = [];
  for (let i = 0; i < count; i += 1) {
    result.push(i === 0 ? base + remainder : base);
  }
  return result;
}

export function calculateCashback(
  amountKurus: Money,
  cashback?: CashbackConfig,
  referenceDate?: ISODate,
): Money {
  if (!cashback || !Number.isFinite(amountKurus) || amountKurus <= 0) {
    return 0;
  }
  if (cashback.until && referenceDate && compareISODate(referenceDate, cashback.until) > 0) {
    return 0;
  }
  if (!Number.isFinite(cashback.value) || cashback.value <= 0) {
    return 0;
  }
  const rawCashback =
    cashback.type === 'percent'
      ? Math.round((amountKurus * cashback.value) / 100)
      : Math.round(cashback.value);
  return Math.min(amountKurus, Math.max(0, rawCashback));
}
