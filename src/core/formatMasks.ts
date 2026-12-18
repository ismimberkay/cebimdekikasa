const CARD_EXPIRY_RE = /^(0[1-9]|1[0-2])\/\d{2}$/;

export function maskCardExpiry(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) {
    return digits;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function isValidCardExpiry(val: string): boolean {
  return CARD_EXPIRY_RE.test(val);
}

export function maskDigits(raw: string, maxLength: number): string {
  const limit = Math.max(0, Math.trunc(maxLength));
  return raw.replace(/\D/g, '').slice(0, limit);
}

export function maskMoneyTyping(raw: string): string {
  const cleaned = raw.replace(/[^0-9.,]/g, '');
  const commaIdx = cleaned.indexOf(',');
  if (commaIdx === -1) {
    return cleaned.replace(/\.{2,}/g, '.');
  }
  const intPart = cleaned.slice(0, commaIdx).replace(/\.{2,}/g, '.');
  const decPart = cleaned
    .slice(commaIdx + 1)
    .replace(/[^0-9]/g, '')
    .slice(0, 2);
  return `${intPart},${decPart}`;
}

export function maskDecimalQty(raw: string, maxDecimals = 8): string {
  const limit = Math.max(0, Math.trunc(maxDecimals));
  const normalized = raw.replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const dotIdx = normalized.indexOf('.');
  if (dotIdx === -1) {
    return normalized;
  }
  const intPart = normalized.slice(0, dotIdx);
  if (limit === 0) {
    return intPart;
  }
  const decPart = normalized
    .slice(dotIdx + 1)
    .replace(/\./g, '')
    .slice(0, limit);
  const safeInt = intPart.length === 0 ? '0' : intPart;
  return `${safeInt}.${decPart}`;
}

export function maskPercentTyping(raw: string): string {
  return maskDecimalQty(raw, 2);
}
