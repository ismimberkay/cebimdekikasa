import { formatISODate, isValidISODate } from '../core/dates';
import { isValidCardExpiry, maskCardExpiry, maskDigits } from '../core/formatMasks';
import { createId } from '../core/ids';
import { toKurus } from '../core/money';
import { BackupPayloadV3Schema, type BackupPayloadV3 } from '../core/schema';
import type {
  Account,
  AssetSide,
  AssetTrade,
  CashbackConfig,
  Category,
  ISODate,
  Money,
  RecurringRule,
  Settings,
  ThemeMode,
  Transaction,
  YearMonth,
} from '../core/types';
import {
  DEFAULT_CASH_ACCOUNT,
  DEFAULT_CASH_ACCOUNT_ID,
  DEFAULT_CATEGORIES,
  SETTINGS_SINGLETON_KEY,
  type CebimdekiKasaDB,
} from './db';

export type LegacyMoneyUnit = 'kurus' | 'tl' | 'unknown';

export interface LegacyExpense {
  id?: string | number;
  merchant?: string;
  amount?: number | string;
  category?: string;
  method?: string;
  isoDate?: string;
  date?: string;
  note?: string;
  description?: string;
  isPayment?: boolean;
  recurringPlanId?: string | number;
  createdAt?: string;
}

export interface LegacyCard {
  id?: string | number;
  name?: string;
  limit?: number | string;
  cutoffDay?: number | string;
  cutoff?: number | string;
  dueOffsetDays?: number | string;
  brand?: string;
  last4?: string;
  expiry?: string;
  number?: string;
  cvc?: unknown;
  cvv?: unknown;
}

export interface LegacyBalanceLog {
  id?: string | number;
  title?: string;
  amount?: number | string;
  date?: string;
  isoDate?: string;
  expenseId?: string | number | null;
  assetId?: string | number | null;
  recurringPlanId?: string | number | null;
  createdAt?: string;
}

export interface LegacyRecurringPlan {
  id?: string | number;
  name?: string;
  amount?: number | string;
  day?: number | string;
  dayOfMonth?: number | string;
  method?: string;
  category?: string;
  autoPay?: boolean;
  autoPost?: boolean;
  active?: boolean;
  cashbackType?: string;
  cashbackValue?: number | string;
  campaignEnd?: string | null;
  campaignEndDate?: string | null;
  until?: string | null;
  startDate?: string;
  lastProcessedMonth?: string | null;
  lastPostedPeriod?: string | null;
}

export interface LegacyRecurringIncome {
  id?: string | number;
  name?: string;
  amount?: number | string;
  day?: number | string;
  dayOfMonth?: number | string;
  active?: boolean;
  startDate?: string;
  lastProcessedMonth?: string | null;
  lastPostedPeriod?: string | null;
}

export interface LegacyAsset {
  id?: string | number;
  type?: string;
  symbol?: string;
  amount?: number | string;
  quantity?: number | string;
  price?: number | string;
  unitPrice?: number | string;
  isoDate?: string;
  date?: string;
  tradeType?: string;
  side?: string;
}

export interface LegacyBackupData {
  dataVersion?: number | string;
  expenses?: LegacyExpense[];
  cards?: LegacyCard[];
  balanceLogs?: LegacyBalanceLog[];
  recurringPlans?: LegacyRecurringPlan[];
  recurringIncome?: LegacyRecurringIncome[];
  recurringIncomes?: LegacyRecurringIncome[];
  assets?: LegacyAsset[];
  categories?: string[];
  methods?: string[];
  isDark?: boolean;
  theme?: string;
  isPrivacyMode?: boolean;
  privacy?: boolean;
  lastSync?: string | null;
}

export interface MigrationOptions {
  unitOverride?: 'kurus' | 'tl';
  now?: ISODate;
  exportedAt?: string;
}

export interface MigrationReport {
  unitUsed: 'kurus' | 'tl';
  accountsMigrated: number;
  categoriesMigrated: number;
  transactionsMigrated: number;
  transfersMigrated: number;
  installmentsMigrated: number;
  recurringRulesMigrated: number;
  assetTradesMigrated: number;
  strippedCvcCount: number;
  skippedCount: number;
  warnings: string[];
}

export interface MigrationResult {
  payload: BackupPayloadV3;
  report: MigrationReport;
  needsUnitConfirmation?: boolean;
}

export const DEFAULT_BANK_ACCOUNT_ID = 'acc_bank_default';
export const PRE_MIGRATION_BACKUP_KEY = 'preMigrationBackup';

const INSTALLMENT_RE = /\s*\((\d+)\s*\/\s*(\d+)\)\s*$/;
const TR_DATE_RE = /^(\d{2})\.(\d{2})\.(\d{4})$/;
const YEAR_MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const POSITIVE_DECIMAL_STR_RE = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;
const LEGACY_ASSET_LOG_PREFIXES = [
  'varlık satışı (tümü):',
  'varlık satışı:',
  'varlık alışı:',
  'varlık alımı:',
  'düzenleme:',
  'iptal:',
];
const LEGACY_ASSET_LOG_RE = /varlık\s+(satış|alış|alım)/i;

const LEGACY_SYMBOL_MAP: Record<string, string> = {
  'gram-altin': 'XAU_G',
  gram_altin: 'XAU_G',
  altin: 'XAU_G',
  xau_g: 'XAU_G',
  usd: 'USD',
  dolar: 'USD',
  eur: 'EUR',
  euro: 'EUR',
  btc: 'BTC',
  bitcoin: 'BTC',
};

function normalizeKey(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR');
}

function safeJsonParseArray<T>(raw: string | null): T[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function getTodayISO(): ISODate {
  const now = new Date();
  return formatISODate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function parseLegacyDate(isoCandidate?: string, fallbackCandidate?: string): ISODate | null {
  for (const raw of [isoCandidate, fallbackCandidate]) {
    if (typeof raw !== 'string') {
      continue;
    }
    const trimmed = raw.trim();
    if (isValidISODate(trimmed)) {
      return trimmed;
    }
    const trMatch = TR_DATE_RE.exec(trimmed);
    if (trMatch) {
      const day = Number(trMatch[1]);
      const month = Number(trMatch[2]);
      const year = Number(trMatch[3]);
      const formatted = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (isValidISODate(formatted)) {
        return formatted;
      }
    }
    if (trimmed.length >= 10) {
      const prefix = trimmed.slice(0, 10);
      if (isValidISODate(prefix)) {
        return prefix;
      }
    }
  }
  return null;
}

function parseLegacyTimestamp(raw: string | undefined, fallback: string): string {
  if (typeof raw === 'string' && raw.trim().length > 0 && !Number.isNaN(Date.parse(raw))) {
    return raw;
  }
  return fallback;
}

function convertAmount(raw: number | string | undefined, unit: 'kurus' | 'tl'): Money | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    return null;
  }
  return unit === 'tl' ? toKurus(num) : Math.round(num);
}

function extractLast4(card: LegacyCard): string | undefined {
  for (const candidate of [card.last4, card.number]) {
    if (typeof candidate !== 'string') {
      continue;
    }
    const digits = candidate.replace(/\D/g, '');
    if (digits.length >= 4) {
      const normalized = maskDigits(digits.slice(-4), 4);
      if (/^\d{4}$/.test(normalized)) {
        return normalized;
      }
    }
  }
  return undefined;
}

function extractExpiry(card: LegacyCard): string | undefined {
  if (typeof card.expiry !== 'string') {
    return undefined;
  }
  const normalized = maskCardExpiry(card.expiry);
  return isValidCardExpiry(normalized) ? normalized : undefined;
}

function clampInt(value: number | string | undefined, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.trunc(num)));
}

function isBankMethodName(method: string): boolean {
  const normalized = normalizeKey(method);
  return (
    normalized.includes('havale') ||
    normalized.includes('eft') ||
    normalized.includes('banka') ||
    normalized.includes('fast')
  );
}

function normalizeAssetSymbol(raw: string | undefined): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const mapped = LEGACY_SYMBOL_MAP[normalizeKey(trimmed)];
  if (mapped) {
    return mapped;
  }
  const sanitized = trimmed.toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
  return sanitized.length > 0 ? sanitized.slice(0, 24) : null;
}

function isLegacyAssetBalanceLogTitle(title: string | undefined): boolean {
  if (typeof title !== 'string') {
    return false;
  }
  const norm = normalizeKey(title);
  if (norm.length === 0) {
    return false;
  }
  if (LEGACY_ASSET_LOG_PREFIXES.some((prefix) => norm.startsWith(prefix))) {
    return true;
  }
  return LEGACY_ASSET_LOG_RE.test(norm);
}

function formatAssetQuantity(
  raw: string | number | undefined,
): { numeric: number; decimal: string } | null {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      return null;
    }
    const numeric = Number(trimmed);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      return null;
    }
    if (POSITIVE_DECIMAL_STR_RE.test(trimmed)) {
      return { numeric, decimal: trimmed };
    }
    const formatted = numeric.toFixed(8).replace(/\.?0+$/, '');
    const decimal =
      formatted === '0' || formatted.length === 0
        ? numeric.toFixed(12).replace(/\.?0+$/, '')
        : formatted;
    return decimal === '0' || decimal.length === 0 ? null : { numeric, decimal };
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) {
      return null;
    }
    const formatted = raw.toFixed(8).replace(/\.?0+$/, '');
    const decimal =
      formatted === '0' || formatted.length === 0
        ? raw.toFixed(12).replace(/\.?0+$/, '')
        : formatted;
    return decimal === '0' || decimal.length === 0 ? null : { numeric: raw, decimal };
  }
  return null;
}

export function readLegacyLocalStorage(storage: Pick<Storage, 'getItem'>): LegacyBackupData {
  const expensesRaw = storage.getItem('exp_logs') ?? storage.getItem('exp_data');
  const recurringIncomeRaw =
    storage.getItem('exp_recurring_income') ?? storage.getItem('exp_recurring_incomes');
  const categoriesRaw = storage.getItem('exp_cats') ?? storage.getItem('exp_categories');
  const darkModeRaw = storage.getItem('dark_mode');
  const themeRaw = storage.getItem('exp_theme');
  const privacyRaw = storage.getItem('privacy_mode') ?? storage.getItem('exp_privacy');
  const versionRaw = storage.getItem('exp_data_version');
  const parsedVersion = versionRaw !== null ? Number.parseInt(versionRaw, 10) : undefined;

  const isDark =
    darkModeRaw !== null
      ? darkModeRaw === 'true'
      : themeRaw === 'dark'
        ? true
        : themeRaw === 'light'
          ? false
          : undefined;

  return {
    ...(parsedVersion !== undefined && Number.isFinite(parsedVersion)
      ? { dataVersion: parsedVersion }
      : {}),
    expenses: safeJsonParseArray<LegacyExpense>(expensesRaw),
    cards: safeJsonParseArray<LegacyCard>(storage.getItem('exp_cards')),
    balanceLogs: safeJsonParseArray<LegacyBalanceLog>(storage.getItem('exp_balance_logs')),
    recurringPlans: safeJsonParseArray<LegacyRecurringPlan>(storage.getItem('exp_recurring_plans')),
    recurringIncomes: safeJsonParseArray<LegacyRecurringIncome>(recurringIncomeRaw),
    assets: safeJsonParseArray<LegacyAsset>(storage.getItem('exp_assets')),
    categories: safeJsonParseArray<string>(categoriesRaw).filter(
      (item): item is string => typeof item === 'string' && item.trim().length > 0,
    ),
    methods: safeJsonParseArray<string>(storage.getItem('exp_methods')).filter(
      (item): item is string => typeof item === 'string' && item.trim().length > 0,
    ),
    ...(isDark !== undefined ? { isDark } : {}),
    ...(themeRaw !== null ? { theme: themeRaw } : {}),
    ...(privacyRaw !== null ? { isPrivacyMode: privacyRaw === 'true' } : {}),
    lastSync: storage.getItem('exp_last_sync'),
  };
}

export function guessLegacyUnit(legacy: LegacyBackupData): LegacyMoneyUnit {
  const values: number[] = [];

  const collect = <T>(list: readonly T[] | undefined, getter: (item: T) => number | string | undefined): void => {
    if (!Array.isArray(list)) {
      return;
    }
    for (const item of list) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      const val = Number(getter(item));
      if (Number.isFinite(val) && val !== 0) {
        values.push(Math.abs(val));
      }
    }
  };

  collect(legacy.expenses, (item) => item.amount);
  collect(legacy.balanceLogs, (item) => item.amount);
  collect(legacy.cards, (item) => item.limit);
  collect(legacy.recurringPlans, (item) => item.amount);
  collect(legacy.recurringIncome, (item) => item.amount);
  collect(legacy.recurringIncomes, (item) => item.amount);
  collect(legacy.assets, (item) => item.price ?? item.unitPrice);

  if (values.length === 0) {
    return 'kurus';
  }

  const sorted = [...values].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const max = sorted[sorted.length - 1] ?? 0;
  const nonIntegerCount = values.filter((v) => !Number.isInteger(v)).length;
  const fractionRatio = nonIntegerCount / values.length;

  if (fractionRatio >= 0.2 && max < 1_000_000) {
    return 'tl';
  }
  if (fractionRatio === 0 && median >= 10_000 && values.length >= 5) {
    return 'kurus';
  }
  return 'unknown';
}

export function migrateLegacyToV3(
  legacy: LegacyBackupData,
  options: MigrationOptions = {},
): MigrationResult {
  const today = options.now ?? getTodayISO();
  const exportedAt = options.exportedAt ?? new Date().toISOString();
  const warnings: string[] = [];

  let unitUsed: 'kurus' | 'tl';
  let needsUnitConfirmation = false;

  if (options.unitOverride) {
    unitUsed = options.unitOverride;
  } else if (legacy.dataVersion !== undefined && legacy.dataVersion !== null) {
    const parsedVersion = Number(legacy.dataVersion);
    if (Number.isFinite(parsedVersion)) {
      unitUsed = parsedVersion >= 2 ? 'kurus' : 'tl';
    } else {
      const guessed = guessLegacyUnit(legacy);
      if (guessed === 'unknown') {
        needsUnitConfirmation = true;
        unitUsed = 'kurus';
      } else {
        unitUsed = guessed;
      }
    }
  } else {
    const guessed = guessLegacyUnit(legacy);
    if (guessed === 'unknown') {
      needsUnitConfirmation = true;
      unitUsed = 'kurus';
    } else {
      unitUsed = guessed;
    }
  }

  const accounts: Account[] = [
    { ...DEFAULT_CASH_ACCOUNT },
    {
      id: DEFAULT_BANK_ACCOUNT_ID,
      name: 'Banka / Havale',
      type: 'bank',
      currency: 'TRY',
      openingBalance: 0,
    },
  ];

  const usedAccountNames = new Set<string>(accounts.map((a) => normalizeKey(a.name)));
  const creditCardByName = new Map<string, string>();
  let strippedCvcCount = 0;
  let skippedCount = 0;

  const rawCards = Array.isArray(legacy.cards) ? legacy.cards : [];
  for (let i = 0; i < rawCards.length; i += 1) {
    const card = rawCards[i];
    if (!card || typeof card !== 'object') {
      skippedCount += 1;
      warnings.push(`Skipped malformed card at index ${i}`);
      continue;
    }

    if ('cvc' in card || 'cvv' in card) {
      if (card.cvc !== undefined || card.cvv !== undefined) {
        strippedCvcCount += 1;
      }
    }

    const rawName = typeof card.name === 'string' && card.name.trim().length > 0 ? card.name.trim() : `Kredi Kartı ${i + 1}`;
    const originalNorm = normalizeKey(rawName);
    let uniqueName = rawName;
    let suffix = 2;
    while (usedAccountNames.has(normalizeKey(uniqueName))) {
      uniqueName = `${rawName} (${suffix})`;
      suffix += 1;
    }
    usedAccountNames.add(normalizeKey(uniqueName));

    const convertedLimit = convertAmount(card.limit, unitUsed);
    const limit = convertedLimit !== null && convertedLimit >= 0 ? convertedLimit : 0;
    const cutoffDay = clampInt(card.cutoffDay ?? card.cutoff, 1, 31, 1);
    const dueOffsetDays = clampInt(card.dueOffsetDays, 1, 60, 10);
    const last4 = extractLast4(card);
    const expiry = extractExpiry(card);
    const brand =
      typeof card.brand === 'string' && card.brand.trim().length > 0
        ? card.brand.trim().slice(0, 64)
        : undefined;

    const account: Account = {
      id: createId(),
      name: uniqueName,
      type: 'credit',
      currency: 'TRY',
      openingBalance: 0,
      credit: {
        limit,
        cutoffDay,
        dueOffsetDays,
        ...(brand !== undefined ? { brand } : {}),
        ...(last4 !== undefined ? { last4 } : {}),
        ...(expiry !== undefined ? { expiry } : {}),
      },
    };

    accounts.push(account);
    if (!creditCardByName.has(originalNorm)) {
      creditCardByName.set(originalNorm, account.id);
    }
    creditCardByName.set(normalizeKey(uniqueName), account.id);
  }

  const categories: Category[] = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  const expenseCatByName = new Map<string, string>();
  for (const cat of categories) {
    if (cat.kind === 'expense') {
      expenseCatByName.set(normalizeKey(cat.name), cat.id);
    }
  }

  const ensureExpenseCategory = (rawName: string | undefined): string => {
    if (typeof rawName !== 'string' || rawName.trim().length === 0) {
      return 'cat_diger';
    }
    const trimmed = rawName.trim().slice(0, 80);
    const norm = normalizeKey(trimmed);
    const existing = expenseCatByName.get(norm);
    if (existing) {
      return existing;
    }
    const created: Category = {
      id: createId(),
      name: trimmed,
      icon: 'tag',
      color: '#6B7280',
      kind: 'expense',
    };
    categories.push(created);
    expenseCatByName.set(norm, created.id);
    return created.id;
  };

  if (Array.isArray(legacy.categories)) {
    for (const catName of legacy.categories) {
      if (typeof catName === 'string' && catName.trim().length > 0) {
        ensureExpenseCategory(catName);
      }
    }
  }

  const resolveAccountId = (method: string | undefined): { accountId: string; matchedCredit: boolean } => {
    if (typeof method === 'string' && method.trim().length > 0) {
      const cardId = creditCardByName.get(normalizeKey(method));
      if (cardId) {
        return { accountId: cardId, matchedCredit: true };
      }
      if (isBankMethodName(method)) {
        return { accountId: DEFAULT_BANK_ACCOUNT_ID, matchedCredit: false };
      }
    }
    return { accountId: DEFAULT_CASH_ACCOUNT_ID, matchedCredit: false };
  };

  const transactions: Transaction[] = [];
  const installmentGroups = new Map<string, string>();
  let transfersMigrated = 0;
  let installmentsMigrated = 0;

  const rawExpenses = Array.isArray(legacy.expenses) ? legacy.expenses : [];
  for (let i = 0; i < rawExpenses.length; i += 1) {
    const exp = rawExpenses[i];
    if (!exp || typeof exp !== 'object') {
      skippedCount += 1;
      warnings.push(`Skipped malformed expense at index ${i}`);
      continue;
    }

    const amount = convertAmount(exp.amount, unitUsed);
    if (amount === null || amount < 0) {
      skippedCount += 1;
      warnings.push(`Skipped expense with invalid amount at index ${i}`);
      continue;
    }

    const parsedDate = parseLegacyDate(exp.isoDate, exp.date);
    const date = parsedDate ?? today;
    if (!parsedDate) {
      warnings.push(`Expense at index ${i} had invalid date; defaulted to ${today}`);
    }

    const createdAt = parseLegacyTimestamp(exp.createdAt, exportedAt);
    const rawMerchant = typeof exp.merchant === 'string' ? exp.merchant.trim() : '';
    const rawNote = exp.note ?? exp.description;
    const note =
      typeof rawNote === 'string' && rawNote.trim().length > 0
        ? rawNote.trim().slice(0, 500)
        : undefined;

    if (exp.isPayment === true) {
      const resolved = resolveAccountId(exp.method);
      let targetCardId = resolved.matchedCredit ? resolved.accountId : undefined;
      if (!targetCardId && rawMerchant.length > 0) {
        for (const [cardNameNorm, cardId] of creditCardByName.entries()) {
          if (normalizeKey(rawMerchant).includes(cardNameNorm)) {
            targetCardId = cardId;
            break;
          }
        }
      }

      if (targetCardId) {
        transactions.push({
          id: createId(),
          type: 'transfer',
          amount,
          date,
          accountId: DEFAULT_CASH_ACCOUNT_ID,
          toAccountId: targetCardId,
          ...(rawMerchant.length > 0 ? { payee: rawMerchant.slice(0, 160) } : {}),
          ...(note !== undefined ? { note } : {}),
          createdAt,
          updatedAt: createdAt,
        });
        transfersMigrated += 1;
        continue;
      }

      warnings.push(`Payment expense at index ${i} had no matching credit card; migrated as bank transfer`);
      transactions.push({
        id: createId(),
        type: 'transfer',
        amount,
        date,
        accountId: DEFAULT_CASH_ACCOUNT_ID,
        toAccountId: DEFAULT_BANK_ACCOUNT_ID,
        ...(rawMerchant.length > 0 ? { payee: rawMerchant.slice(0, 160) } : {}),
        ...(note !== undefined ? { note } : {}),
        createdAt,
        updatedAt: createdAt,
      });
      transfersMigrated += 1;
      continue;
    }

    const { accountId } = resolveAccountId(exp.method);
    const categoryId = ensureExpenseCategory(exp.category);

    let payee = rawMerchant;
    let installment: Transaction['installment'];
    const instMatch = INSTALLMENT_RE.exec(rawMerchant);
    if (instMatch) {
      const index = Number(instMatch[1]);
      const count = Number(instMatch[2]);
      if (Number.isInteger(index) && Number.isInteger(count) && index >= 1 && count >= 1 && index <= count) {
        payee = rawMerchant.replace(INSTALLMENT_RE, '').trim();
        const groupKey = `${normalizeKey(payee)}|${accountId}|${count}`;
        let groupId = installmentGroups.get(groupKey);
        if (!groupId) {
          groupId = createId();
          installmentGroups.set(groupKey, groupId);
        }
        installment = { groupId, index, count };
        installmentsMigrated += 1;
      }
    }

    transactions.push({
      id: createId(),
      type: 'expense',
      amount,
      date,
      accountId,
      categoryId,
      ...(payee.length > 0 ? { payee: payee.slice(0, 160) } : {}),
      ...(note !== undefined ? { note } : {}),
      ...(installment !== undefined ? { installment } : {}),
      createdAt,
      updatedAt: createdAt,
    });
  }

  const rawBalanceLogs = Array.isArray(legacy.balanceLogs) ? legacy.balanceLogs : [];
  for (let i = 0; i < rawBalanceLogs.length; i += 1) {
    const log = rawBalanceLogs[i];
    if (!log || typeof log !== 'object') {
      skippedCount += 1;
      warnings.push(`Skipped malformed balanceLog at index ${i}`);
      continue;
    }

    if (
      (log.expenseId !== undefined && log.expenseId !== null) ||
      (log.assetId !== undefined && log.assetId !== null) ||
      (log.recurringPlanId !== undefined && log.recurringPlanId !== null) ||
      isLegacyAssetBalanceLogTitle(log.title)
    ) {
      continue;
    }

    const amount = convertAmount(log.amount, unitUsed);
    if (amount === null || amount === 0) {
      skippedCount += 1;
      continue;
    }

    const parsedDate = parseLegacyDate(log.isoDate, log.date);
    const date = parsedDate ?? today;
    const createdAt = parseLegacyTimestamp(log.createdAt, exportedAt);
    const title =
      typeof log.title === 'string' && log.title.trim().length > 0
        ? log.title.trim().slice(0, 160)
        : undefined;

    transactions.push({
      id: createId(),
      type: amount > 0 ? 'income' : 'expense',
      amount: Math.abs(amount),
      date,
      accountId: DEFAULT_CASH_ACCOUNT_ID,
      categoryId: amount > 0 ? 'cat_ek_gelir' : 'cat_diger',
      ...(title !== undefined ? { payee: title } : {}),
      createdAt,
      updatedAt: createdAt,
    });
  }

  const recurringRules: RecurringRule[] = [];
  const rawPlans = Array.isArray(legacy.recurringPlans) ? legacy.recurringPlans : [];
  for (let i = 0; i < rawPlans.length; i += 1) {
    const plan = rawPlans[i];
    if (!plan || typeof plan !== 'object') {
      skippedCount += 1;
      warnings.push(`Skipped malformed recurring plan at index ${i}`);
      continue;
    }

    const amount = convertAmount(plan.amount, unitUsed);
    if (amount === null || amount <= 0) {
      skippedCount += 1;
      warnings.push(`Skipped recurring plan with invalid amount at index ${i}`);
      continue;
    }

    const name =
      typeof plan.name === 'string' && plan.name.trim().length > 0
        ? plan.name.trim().slice(0, 120)
        : `Düzenli Ödeme ${i + 1}`;
    const { accountId } = resolveAccountId(plan.method);
    const categoryId = plan.category ? ensureExpenseCategory(plan.category) : 'cat_abonelik';
    const dayOfMonth = clampInt(plan.dayOfMonth ?? plan.day, 1, 31, 1);
    const startDate = parseLegacyDate(plan.startDate) ?? today;

    const rawLastPeriod = plan.lastPostedPeriod ?? plan.lastProcessedMonth;
    const lastPostedPeriod: YearMonth | undefined =
      typeof rawLastPeriod === 'string' && YEAR_MONTH_RE.test(rawLastPeriod.trim())
        ? rawLastPeriod.trim()
        : undefined;

    let cashback: CashbackConfig | undefined;
    if (plan.cashbackType === 'percent' || plan.cashbackType === 'fixed') {
      const rawCb = Number(plan.cashbackValue);
      if (Number.isFinite(rawCb) && rawCb > 0) {
        const value =
          plan.cashbackType === 'fixed'
            ? (convertAmount(rawCb, unitUsed) ?? 0)
            : Math.min(100, rawCb);
        if (value > 0) {
          const until =
            parseLegacyDate(plan.until ?? plan.campaignEndDate ?? plan.campaignEnd ?? undefined) ??
            undefined;
          cashback = {
            type: plan.cashbackType,
            value,
            ...(until !== undefined ? { until } : {}),
          };
        }
      }
    }

    recurringRules.push({
      id: createId(),
      kind: 'expense',
      name,
      amount,
      dayOfMonth,
      accountId,
      categoryId,
      autoPost: Boolean(plan.autoPost ?? plan.autoPay ?? true),
      active: plan.active !== false,
      ...(cashback !== undefined ? { cashback } : {}),
      startDate,
      ...(lastPostedPeriod !== undefined ? { lastPostedPeriod } : {}),
    });
  }

  const rawIncomes = [
    ...(Array.isArray(legacy.recurringIncome) ? legacy.recurringIncome : []),
    ...(Array.isArray(legacy.recurringIncomes) ? legacy.recurringIncomes : []),
  ];
  for (let i = 0; i < rawIncomes.length; i += 1) {
    const inc = rawIncomes[i];
    if (!inc || typeof inc !== 'object') {
      skippedCount += 1;
      warnings.push(`Skipped malformed recurring income at index ${i}`);
      continue;
    }

    const amount = convertAmount(inc.amount, unitUsed);
    if (amount === null || amount <= 0) {
      skippedCount += 1;
      warnings.push(`Skipped recurring income with invalid amount at index ${i}`);
      continue;
    }

    const name =
      typeof inc.name === 'string' && inc.name.trim().length > 0
        ? inc.name.trim().slice(0, 120)
        : `Düzenli Gelir ${i + 1}`;
    const dayOfMonth = clampInt(inc.dayOfMonth ?? inc.day, 1, 31, 1);
    const startDate = parseLegacyDate(inc.startDate) ?? today;
    const rawLastPeriod = inc.lastPostedPeriod ?? inc.lastProcessedMonth;
    const lastPostedPeriod: YearMonth | undefined =
      typeof rawLastPeriod === 'string' && YEAR_MONTH_RE.test(rawLastPeriod.trim())
        ? rawLastPeriod.trim()
        : undefined;

    recurringRules.push({
      id: createId(),
      kind: 'income',
      name,
      amount,
      dayOfMonth,
      accountId: DEFAULT_CASH_ACCOUNT_ID,
      categoryId: 'cat_maas',
      autoPost: true,
      active: inc.active !== false,
      startDate,
      ...(lastPostedPeriod !== undefined ? { lastPostedPeriod } : {}),
    });
  }

  const assetTrades: AssetTrade[] = [];
  const rawAssets = Array.isArray(legacy.assets) ? legacy.assets : [];
  for (let i = 0; i < rawAssets.length; i += 1) {
    const asset = rawAssets[i];
    if (!asset || typeof asset !== 'object') {
      skippedCount += 1;
      warnings.push(`Skipped malformed asset at index ${i}`);
      continue;
    }

    const symbol = normalizeAssetSymbol(asset.symbol ?? asset.type);
    const parsedQty = formatAssetQuantity(asset.quantity ?? asset.amount);
    const unitPrice = convertAmount(asset.unitPrice ?? asset.price, unitUsed);

    if (!symbol || !parsedQty || unitPrice === null || unitPrice < 0) {
      skippedCount += 1;
      warnings.push(`Skipped invalid asset trade at index ${i}`);
      continue;
    }

    const side: AssetSide =
      (asset.side ?? asset.tradeType) === 'sell' ? 'sell' : 'buy';
    const date = parseLegacyDate(asset.isoDate, asset.date) ?? today;
    const quantity = parsedQty.decimal;
    const tradeId = createId();
    const cashTxId = createId();

    const trade: AssetTrade = {
      id: tradeId,
      symbol,
      side,
      quantity,
      unitPrice,
      date,
      cashTxId,
    };

    const cashAmount = Math.round(parsedQty.numeric * unitPrice);
    const cashTx: Transaction = {
      id: cashTxId,
      type: side === 'buy' ? 'expense' : 'income',
      amount: cashAmount,
      date,
      accountId: DEFAULT_CASH_ACCOUNT_ID,
      payee: `${symbol} ${side === 'buy' ? 'Alım' : 'Satım'}`,
      assetTradeId: tradeId,
      createdAt: exportedAt,
      updatedAt: exportedAt,
    };

    assetTrades.push(trade);
    transactions.push(cashTx);
  }

  let theme: ThemeMode = 'system';
  if (legacy.theme === 'dark' || legacy.theme === 'light' || legacy.theme === 'system') {
    theme = legacy.theme;
  } else if (legacy.isDark === true) {
    theme = 'dark';
  } else if (legacy.isDark === false) {
    theme = 'light';
  }

  const lastBackupAt =
    typeof legacy.lastSync === 'string' && !Number.isNaN(Date.parse(legacy.lastSync))
      ? legacy.lastSync
      : undefined;

  const settings: Settings = {
    theme,
    privacy: Boolean(legacy.isPrivacyMode ?? legacy.privacy ?? false),
    ...(lastBackupAt !== undefined ? { lastBackupAt } : {}),
    schemaVersion: 3,
  };

  const payload = BackupPayloadV3Schema.parse({
    schemaVersion: 3,
    exportedAt,
    accounts,
    categories,
    transactions,
    recurringRules,
    assetTrades,
    budgets: [],
    settings,
  });

  const report: MigrationReport = {
    unitUsed,
    accountsMigrated: accounts.length,
    categoriesMigrated: categories.length,
    transactionsMigrated: transactions.length,
    transfersMigrated,
    installmentsMigrated,
    recurringRulesMigrated: recurringRules.length,
    assetTradesMigrated: assetTrades.length,
    strippedCvcCount,
    skippedCount,
    warnings,
  };

  return {
    payload,
    report,
    ...(needsUnitConfirmation ? { needsUnitConfirmation: true } : {}),
  };
}

export async function snapshotCurrentDbToMeta(
  db: CebimdekiKasaDB,
  metaKey: string = PRE_MIGRATION_BACKUP_KEY,
): Promise<void> {
  const [accounts, categories, transactions, recurringRules, assetTrades, budgets, settingsRow] =
    await Promise.all([
      db.accounts.toArray(),
      db.categories.toArray(),
      db.transactions.toArray(),
      db.recurringRules.toArray(),
      db.assetTrades.toArray(),
      db.budgets.toArray(),
      db.settings.get(SETTINGS_SINGLETON_KEY),
    ]);

  const nowIso = new Date().toISOString();
  await db.meta.put({
    key: metaKey,
    value: {
      snapshotAt: nowIso,
      accounts,
      categories,
      transactions,
      recurringRules,
      assetTrades,
      budgets,
      settings: settingsRow ?? null,
    },
    updatedAt: nowIso,
  });
}

export async function importLegacyIntoDb(
  db: CebimdekiKasaDB,
  legacy: LegacyBackupData,
  options: MigrationOptions = {},
): Promise<MigrationResult> {
  const result = migrateLegacyToV3(legacy, options);
  if (result.needsUnitConfirmation && !options.unitOverride) {
    throw new Error('Legacy backup requires unit confirmation (kurus or tl)');
  }

  await db.transaction(
    'rw',
    [
      db.accounts,
      db.categories,
      db.transactions,
      db.recurringRules,
      db.assetTrades,
      db.budgets,
      db.settings,
      db.meta,
    ],
    async () => {
      await snapshotCurrentDbToMeta(db, PRE_MIGRATION_BACKUP_KEY);

      await Promise.all([
        db.accounts.clear(),
        db.categories.clear(),
        db.transactions.clear(),
        db.recurringRules.clear(),
        db.assetTrades.clear(),
        db.budgets.clear(),
      ]);

      await Promise.all([
        db.accounts.bulkAdd(result.payload.accounts),
        db.categories.bulkAdd(result.payload.categories),
        db.transactions.bulkAdd(result.payload.transactions),
        db.recurringRules.bulkAdd(result.payload.recurringRules),
        db.assetTrades.bulkAdd(result.payload.assetTrades),
        db.budgets.bulkAdd(result.payload.budgets),
        db.settings.put({
          key: SETTINGS_SINGLETON_KEY,
          ...result.payload.settings,
        }),
      ]);
    },
  );

  return result;
}
