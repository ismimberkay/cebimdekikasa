import Dexie, { type EntityTable } from 'dexie';
import type {
  Account,
  AssetTrade,
  Budget,
  Category,
  RecurringRule,
  Settings,
  Transaction,
} from '../core/types';

export const DEFAULT_DB_NAME = 'cebimdekikasa_v3';
export const SETTINGS_SINGLETON_KEY = 'singleton' as const;
export const DEFAULT_CASH_ACCOUNT_ID = 'acc_cash_default';

export interface SettingsRecord extends Settings {
  key: typeof SETTINGS_SINGLETON_KEY;
}

export interface MetaRecord {
  key: string;
  value: unknown;
  updatedAt: string;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  privacy: false,
  schemaVersion: 3,
};

export const DEFAULT_CATEGORIES: readonly Category[] = [
  { id: 'cat_market', name: 'Market', icon: 'shopping-cart', color: '#10B981', kind: 'expense' },
  { id: 'cat_yemek', name: 'Yemek', icon: 'utensils', color: '#F59E0B', kind: 'expense' },
  { id: 'cat_ulasim', name: 'Ulaşım', icon: 'bus', color: '#3B82F6', kind: 'expense' },
  { id: 'cat_fatura', name: 'Fatura', icon: 'file-text', color: '#EF4444', kind: 'expense' },
  { id: 'cat_saglik', name: 'Sağlık', icon: 'heart-pulse', color: '#EC4899', kind: 'expense' },
  { id: 'cat_eglence', name: 'Eğlence', icon: 'film', color: '#8B5CF6', kind: 'expense' },
  { id: 'cat_giyim', name: 'Giyim', icon: 'shirt', color: '#06B6D4', kind: 'expense' },
  { id: 'cat_abonelik', name: 'Abonelik', icon: 'repeat', color: '#6366F1', kind: 'expense' },
  { id: 'cat_diger', name: 'Diğer', icon: 'tag', color: '#6B7280', kind: 'expense' },
  { id: 'cat_maas', name: 'Maaş', icon: 'briefcase', color: '#0F9F6E', kind: 'income' },
  { id: 'cat_ek_gelir', name: 'Ek Gelir', icon: 'plus-circle', color: '#14B8A6', kind: 'income' },
  {
    id: 'cat_yatirim_geliri',
    name: 'Yatırım Geliri',
    icon: 'trending-up',
    color: '#22C55E',
    kind: 'income',
  },
];

export const DEFAULT_CASH_ACCOUNT: Account = {
  id: DEFAULT_CASH_ACCOUNT_ID,
  name: 'Nakit',
  type: 'cash',
  currency: 'TRY',
  openingBalance: 0,
};

export class CebimdekiKasaDB extends Dexie {
  accounts!: EntityTable<Account, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  transactions!: EntityTable<Transaction, 'id'>;
  recurringRules!: EntityTable<RecurringRule, 'id'>;
  assetTrades!: EntityTable<AssetTrade, 'id'>;
  budgets!: EntityTable<Budget, 'id'>;
  settings!: EntityTable<SettingsRecord, 'key'>;
  meta!: EntityTable<MetaRecord, 'key'>;

  constructor(name: string = DEFAULT_DB_NAME) {
    super(name);
    this.version(1).stores({
      accounts: 'id, name, type, archived',
      categories: 'id, name, kind',
      transactions:
        'id, type, date, accountId, toAccountId, categoryId, recurringId, assetTradeId, deletedAt, installment.groupId',
      recurringRules: 'id, kind, accountId, active',
      assetTrades: 'id, symbol, side, date, cashTxId',
      budgets: 'id, period, categoryId',
      settings: 'key',
      meta: 'key',
    });
  }
}

export function createDatabase(name: string = DEFAULT_DB_NAME): CebimdekiKasaDB {
  return new CebimdekiKasaDB(name);
}

export const db = createDatabase();

export async function requestPersistentStorage(): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persist !== 'function'
  ) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function seedDefaultData(database: CebimdekiKasaDB = db): Promise<void> {
  await database.transaction(
    'rw',
    [database.accounts, database.categories, database.settings],
    async () => {
      const catCount = await database.categories.count();
      if (catCount === 0) {
        await database.categories.bulkAdd(DEFAULT_CATEGORIES.map((c) => ({ ...c })));
      }

      const accCount = await database.accounts.count();
      if (accCount === 0) {
        await database.accounts.add({ ...DEFAULT_CASH_ACCOUNT });
      }

      const existingSettings = await database.settings.get(SETTINGS_SINGLETON_KEY);
      if (!existingSettings) {
        await database.settings.put({
          key: SETTINGS_SINGLETON_KEY,
          ...DEFAULT_SETTINGS,
        });
      }
    },
  );
}
