import { isValidISODate } from '../core/dates';
import { fromKurus, parseTRAmount, toKurus } from '../core/money';
import { BackupPayloadV3Schema, validateBackupV3, type BackupPayloadV3 } from '../core/schema';
import type {
  Account,
  Category,
  ISODate,
  Money,
  Settings,
  Transaction,
  TransactionType,
} from '../core/types';
import { SETTINGS_SINGLETON_KEY, type CebimdekiKasaDB } from './db';
import {
  migrateLegacyToV3,
  PRE_MIGRATION_BACKUP_KEY,
  snapshotCurrentDbToMeta,
  type LegacyBackupData,
  type MigrationOptions,
  type MigrationReport,
} from './migration';
import { getSettings, updateSettings } from './repositories/settingsRepo';

export type ImportBackupOptions = MigrationOptions;

export type ImportBackupResult =
  | {
      ok: true;
      sourceVersion: 3;
      payload: BackupPayloadV3;
    }
  | {
      ok: true;
      sourceVersion: 'legacy';
      payload: BackupPayloadV3;
      report: MigrationReport;
    }
  | {
      ok: false;
      needsUnitConfirmation?: boolean;
      report?: MigrationReport;
      errors: string[];
    };

export interface ParsedCSVRow {
  line: number;
  date: ISODate;
  amount: Money;
  type: TransactionType;
  payee: string;
  category?: string;
}

export interface SkippedCSVRow {
  line: number;
  reason: string;
}

export interface ParsedCSVResult {
  headers: string[];
  rows: ParsedCSVRow[];
  skippedRows: SkippedCSVRow[];
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const TR_DOT_DATE_RE = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/;
const TR_SLASH_DATE_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLegacyBackupShape(raw: Record<string, unknown>): boolean {
  return (
    Array.isArray(raw['expenses']) ||
    Array.isArray(raw['cards']) ||
    Array.isArray(raw['balanceLogs']) ||
    Array.isArray(raw['assets']) ||
    Array.isArray(raw['recurringPlans']) ||
    Array.isArray(raw['recurringIncome']) ||
    Array.isArray(raw['recurringIncomes'])
  );
}

async function commitPayloadToDb(db: CebimdekiKasaDB, payload: BackupPayloadV3): Promise<void> {
  const restoredSettings: Settings = {
    theme: payload.settings.theme,
    privacy: payload.settings.privacy,
    schemaVersion: 3,
  };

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
        db.accounts.bulkAdd(payload.accounts),
        db.categories.bulkAdd(payload.categories),
        db.transactions.bulkAdd(payload.transactions),
        db.recurringRules.bulkAdd(payload.recurringRules),
        db.assetTrades.bulkAdd(payload.assetTrades),
        db.budgets.bulkAdd(payload.budgets),
        db.settings.put({
          key: SETTINGS_SINGLETON_KEY,
          ...restoredSettings,
        }),
      ]);
    },
  );
}

export async function exportBackupV3(
  db: CebimdekiKasaDB,
  nowIso: string = new Date().toISOString(),
): Promise<BackupPayloadV3> {
  const [accounts, categories, transactions, recurringRules, assetTrades, budgets] =
    await Promise.all([
      db.accounts.toArray(),
      db.categories.toArray(),
      db.transactions.toArray(),
      db.recurringRules.toArray(),
      db.assetTrades.toArray(),
      db.budgets.toArray(),
    ]);

  const updatedSettings = await updateSettings(db, { lastBackupAt: nowIso });
  const currentSettings = updatedSettings ?? (await getSettings(db));

  return BackupPayloadV3Schema.parse({
    schemaVersion: 3,
    exportedAt: nowIso,
    accounts,
    categories,
    transactions,
    recurringRules,
    assetTrades,
    budgets,
    settings: currentSettings,
  });
}

export async function importBackup(
  db: CebimdekiKasaDB,
  rawJson: unknown,
  options: ImportBackupOptions = {},
): Promise<ImportBackupResult> {
  if (!isRecord(rawJson)) {
    return { ok: false, errors: ['Backup payload must be a JSON object'] };
  }

  if (rawJson['schemaVersion'] === 3) {
    const validated = validateBackupV3(rawJson);
    if (!validated.ok) {
      return { ok: false, errors: validated.errors };
    }
    await commitPayloadToDb(db, validated.data);
    return {
      ok: true,
      sourceVersion: 3,
      payload: validated.data,
    };
  }

  if (isLegacyBackupShape(rawJson)) {
    const migrated = migrateLegacyToV3(rawJson as LegacyBackupData, options);
    if (migrated.needsUnitConfirmation && !options.unitOverride) {
      return {
        ok: false,
        needsUnitConfirmation: true,
        report: migrated.report,
        errors: ['Legacy backup requires unit confirmation (kurus or tl)'],
      };
    }

    await commitPayloadToDb(db, migrated.payload);
    return {
      ok: true,
      sourceVersion: 'legacy',
      payload: migrated.payload,
      report: migrated.report,
    };
  }

  return { ok: false, errors: ['Unsupported or malformed backup format'] };
}

function sanitizeCsvCell(raw: string): string {
  const safe =
    FORMULA_PREFIX_RE.test(raw) || FORMULA_PREFIX_RE.test(raw.trimStart()) ? `'${raw}` : raw;
  if (safe.includes(';') || safe.includes('"') || safe.includes('\n') || safe.includes('\r')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function sanitizeTsvCell(raw: string): string {
  const safe =
    FORMULA_PREFIX_RE.test(raw) || FORMULA_PREFIX_RE.test(raw.trimStart()) ? `'${raw}` : raw;
  return safe.replace(/[\t\r\n]+/g, ' ');
}

function formatKurusTRPlain(amount: Money): string {
  return fromKurus(amount).toFixed(2).replace('.', ',');
}

function transactionTypeLabel(type: TransactionType): string {
  if (type === 'income') {
    return 'Gelir';
  }
  if (type === 'transfer') {
    return 'Transfer';
  }
  return 'Gider';
}

export function exportTransactionsCSV(
  transactions: readonly Transaction[],
  accounts: readonly Account[],
  categories: readonly Category[],
): string {
  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const header = [
    'Tarih',
    'Tür',
    'Tutar (TL)',
    'Hesap',
    'Hedef Hesap',
    'Kategori',
    'Açıklama',
    'Not',
    'Taksit',
  ].join(';');

  const lines = [header];

  for (const tx of transactions) {
    if (tx.deletedAt !== undefined) {
      continue;
    }

    const accountName = accountMap.get(tx.accountId) ?? tx.accountId;
    const toAccountName =
      tx.toAccountId !== undefined ? (accountMap.get(tx.toAccountId) ?? tx.toAccountId) : '';
    const categoryName =
      tx.categoryId !== undefined ? (categoryMap.get(tx.categoryId) ?? tx.categoryId) : '';
    const installmentText =
      tx.installment !== undefined ? `${tx.installment.index}/${tx.installment.count}` : '';

    const row = [
      sanitizeCsvCell(tx.date),
      sanitizeCsvCell(transactionTypeLabel(tx.type)),
      formatKurusTRPlain(tx.amount),
      sanitizeCsvCell(accountName),
      sanitizeCsvCell(toAccountName),
      sanitizeCsvCell(categoryName),
      sanitizeCsvCell(tx.payee ?? ''),
      sanitizeCsvCell(tx.note ?? ''),
      sanitizeCsvCell(installmentText),
    ];

    lines.push(row.join(';'));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

export function exportTransactionsTSV(
  transactions: readonly Transaction[],
  accounts: readonly Account[],
  categories: readonly Category[],
): string {
  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const header = ['Tarih', 'Tür', 'Hesap', 'Kategori', 'Yer', 'Tutar (TL)', 'Not'].join('\t');
  const lines = [header];

  for (const tx of transactions) {
    if (tx.deletedAt !== undefined) {
      continue;
    }

    const accountName = accountMap.get(tx.accountId) ?? tx.accountId;
    const toAccountName =
      tx.toAccountId !== undefined ? (accountMap.get(tx.toAccountId) ?? tx.toAccountId) : '';
    const accountDisplay =
      tx.type === 'transfer' && toAccountName.length > 0
        ? `${accountName} → ${toAccountName}`
        : accountName;
    const categoryName =
      tx.categoryId !== undefined ? (categoryMap.get(tx.categoryId) ?? tx.categoryId) : '';

    const row = [
      sanitizeTsvCell(tx.date),
      sanitizeTsvCell(transactionTypeLabel(tx.type)),
      sanitizeTsvCell(accountDisplay),
      sanitizeTsvCell(categoryName),
      sanitizeTsvCell(tx.payee ?? ''),
      formatKurusTRPlain(tx.amount),
      sanitizeTsvCell(tx.note ?? ''),
    ];

    lines.push(row.join('\t'));
  }

  return lines.join('\n');
}

function detectDelimiter(headerLine: string): string {
  const semicolons = (headerLine.match(/;/g) ?? []).length;
  const commas = (headerLine.match(/,/g) ?? []).length;
  const tabs = (headerLine.match(/\t/g) ?? []).length;
  if (semicolons >= commas && semicolons >= tabs && semicolons > 0) {
    return ';';
  }
  if (tabs >= commas && tabs > 0) {
    return '\t';
  }
  return ',';
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }

  cells.push(current.trim());
  return cells;
}

function parseCsvDate(raw: string): ISODate | null {
  const trimmed = raw.trim();
  if (isValidISODate(trimmed)) {
    return trimmed;
  }
  const dotMatch = TR_DOT_DATE_RE.exec(trimmed);
  if (dotMatch) {
    const d = Number(dotMatch[1]);
    const m = Number(dotMatch[2]);
    const y = Number(dotMatch[3]);
    const iso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return isValidISODate(iso) ? iso : null;
  }
  const slashMatch = TR_SLASH_DATE_RE.exec(trimmed);
  if (slashMatch) {
    const d = Number(slashMatch[1]);
    const m = Number(slashMatch[2]);
    const y = Number(slashMatch[3]);
    const iso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return isValidISODate(iso) ? iso : null;
  }
  return null;
}

function normalizeHeader(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR');
}

function findColumnIndex(headers: readonly string[], aliases: readonly string[]): number {
  for (let i = 0; i < headers.length; i += 1) {
    const h = headers[i];
    if (h !== undefined && aliases.includes(h)) {
      return i;
    }
  }
  return -1;
}

export function parseTransactionsCSV(csvText: string): ParsedCSVResult {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const rawLines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length === 0) {
    return { headers: [], rows: [], skippedRows: [] };
  }

  const firstLine = rawLines[0] ?? '';
  const delimiter = detectDelimiter(firstLine);
  const headers = parseCsvLine(firstLine, delimiter);
  const normHeaders = headers.map(normalizeHeader);

  const dateIdx = findColumnIndex(normHeaders, [
    'tarih',
    'işlem tarihi',
    'islem tarihi',
    'date',
    'valör',
    'valor',
  ]);
  const amountIdx = findColumnIndex(normHeaders, [
    'tutar',
    'tutar (tl)',
    'miktar',
    'amount',
    'tutar tl',
  ]);
  const payeeIdx = findColumnIndex(normHeaders, [
    'açıklama',
    'aciklama',
    'işlem açıklaması',
    'islem aciklamasi',
    'payee',
    'description',
    'merchant',
  ]);
  const typeIdx = findColumnIndex(normHeaders, ['tür', 'tur', 'type', 'işlem tipi', 'islem tipi']);
  const categoryIdx = findColumnIndex(normHeaders, ['kategori', 'category']);

  const rows: ParsedCSVRow[] = [];
  const skippedRows: SkippedCSVRow[] = [];

  if (dateIdx === -1 || amountIdx === -1) {
    return {
      headers,
      rows,
      skippedRows: [{ line: 1, reason: 'Missing required date or amount column header' }],
    };
  }

  for (let i = 1; i < rawLines.length; i += 1) {
    const lineNum = i + 1;
    const rawLine = rawLines[i];
    if (!rawLine) {
      continue;
    }
    const cols = parseCsvLine(rawLine, delimiter);
    const rawDate = cols[dateIdx] ?? '';
    const rawAmount = cols[amountIdx] ?? '';
    const rawPayee = payeeIdx >= 0 ? (cols[payeeIdx] ?? '') : '';
    const rawType = typeIdx >= 0 ? (cols[typeIdx] ?? '') : '';
    const rawCategory = categoryIdx >= 0 ? (cols[categoryIdx] ?? '') : '';

    const date = parseCsvDate(rawDate);
    if (!date) {
      skippedRows.push({ line: lineNum, reason: `Invalid date: "${rawDate}"` });
      continue;
    }

    const parsedTl = parseTRAmount(rawAmount);
    if (!Number.isFinite(parsedTl) || parsedTl === 0) {
      skippedRows.push({ line: lineNum, reason: `Invalid amount: "${rawAmount}"` });
      continue;
    }

    const kurusSigned = toKurus(parsedTl);
    const normType = normalizeHeader(rawType);
    let type: TransactionType;
    if (normType === 'gelir' || normType === 'income') {
      type = 'income';
    } else if (normType === 'transfer') {
      type = 'transfer';
    } else if (normType === 'gider' || normType === 'expense') {
      type = 'expense';
    } else {
      type = kurusSigned > 0 ? 'income' : 'expense';
    }

    rows.push({
      line: lineNum,
      date,
      amount: Math.abs(kurusSigned),
      type,
      payee: rawPayee.replace(/^'/, '').trim(),
      ...(rawCategory.length > 0 ? { category: rawCategory.replace(/^'/, '').trim() } : {}),
    });
  }

  return { headers, rows, skippedRows };
}
