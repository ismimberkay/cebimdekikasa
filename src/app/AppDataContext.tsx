import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { formatISODate } from '../core/dates';
import type {
  Account,
  AssetTrade,
  Budget,
  Category,
  ISODate,
  RecurringRule,
  Settings,
  Transaction,
} from '../core/types';
import {
  DEFAULT_SETTINGS,
  db,
  requestPersistentStorage,
  seedDefaultData,
} from '../data/db';
import {
  getSettings,
  listAccounts,
  listBudgets,
  listCategories,
  listRecurringRules,
  listTrades,
  listTransactions,
  processDueRules,
  purgeExpiredTrash,
  updateSettings as updateSettingsRepo,
} from '../data/repositories';
import type { UpdateSettingsPatch } from '../data/repositories';
import { fetchMarketPrices } from '../services/marketPrices';
import type { MarketPricesRecord } from '../services/marketPrices';

export const ONBOARDING_META_KEY = 'onboardingDone';
export const TOUR_DISMISSED_META_KEY = 'tourDismissed';

export function getTodayISO(): ISODate {
  const now = new Date();
  return formatISODate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export interface AppDataContextValue {
  accounts: Account[];
  activeAccounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  deletedTransactions: Transaction[];
  recurringRules: RecurringRule[];
  assetTrades: AssetTrade[];
  budgets: Budget[];
  settings: Settings;
  marketPrices: MarketPricesRecord;
  marketPricesFetchedAt: number | null;
  marketPricesLoading: boolean;
  onboardingDone: boolean;
  tourDismissed: boolean;
  loading: boolean;
  error: string | null;
  retry: () => Promise<void>;
  refresh: () => Promise<void>;
  refreshMarketPrices: (forceRefresh?: boolean) => Promise<void>;
  updateAppSettings: (patch: UpdateSettingsPatch) => Promise<void>;
  markOnboardingDone: () => Promise<void>;
  dismissTour: () => Promise<void>;
}

const EMPTY_MARKET_PRICES: MarketPricesRecord = {
  USD: null,
  EUR: null,
  XAU_G: null,
  BTC: null,
};

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [deletedTransactions, setDeletedTransactions] = useState<Transaction[]>([]);
  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>([]);
  const [assetTrades, setAssetTrades] = useState<AssetTrade[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT_SETTINGS });
  const [marketPrices, setMarketPrices] = useState<MarketPricesRecord>({ ...EMPTY_MARKET_PRICES });
  const [marketPricesFetchedAt, setMarketPricesFetchedAt] = useState<number | null>(null);
  const [marketPricesLoading, setMarketPricesLoading] = useState(false);
  const [onboardingDone, setOnboardingDone] = useState(true);
  const [tourDismissed, setTourDismissed] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  const loadAll = useCallback(async () => {
    const [
      allAccounts,
      allCategories,
      activeTxs,
      trashedTxs,
      allRules,
      allTrades,
      allBudgets,
      loadedSettings,
      onboardingMeta,
      tourMeta,
    ] = await Promise.all([
      listAccounts(db, { includeArchived: true }),
      listCategories(db),
      listTransactions(db, { includeDeleted: false }),
      listTransactions(db, { onlyDeleted: true }),
      listRecurringRules(db),
      listTrades(db),
      listBudgets(db),
      getSettings(db),
      db.meta.get(ONBOARDING_META_KEY),
      db.meta.get(TOUR_DISMISSED_META_KEY),
    ]);

    if (!mountedRef.current) {
      return;
    }

    setAccounts(allAccounts);
    setCategories(allCategories);
    setTransactions(activeTxs);
    setDeletedTransactions(trashedTxs);
    setRecurringRules(allRules);
    setAssetTrades(allTrades);
    setBudgets(allBudgets);
    setSettings(loadedSettings);
    setOnboardingDone(Boolean(onboardingMeta?.value));
    setTourDismissed(Boolean(tourMeta?.value));
  }, []);

  const refreshMarketPrices = useCallback(async (forceRefresh = false) => {
    setMarketPricesLoading(true);
    try {
      const result = await fetchMarketPrices({ db, forceRefresh });
      if (!mountedRef.current) {
        return;
      }
      setMarketPrices(result.prices);
      setMarketPricesFetchedAt(result.fetchedAt);
    } finally {
      if (mountedRef.current) {
        setMarketPricesLoading(false);
      }
    }
  }, []);

  const bootstrap = useCallback(async () => {
    if (mountedRef.current) {
      setError(null);
      setLoading(true);
    }
    if (typeof indexedDB === 'undefined') {
      if (mountedRef.current) {
        setLoading(false);
      }
      return;
    }
    try {
      await seedDefaultData(db);
      const today = getTodayISO();
      await Promise.all([
        processDueRules(db, today),
        purgeExpiredTrash(db, 30),
        requestPersistentStorage(),
      ]);
      await loadAll();
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error && err.message.trim().length > 0
            ? err.message
            : 'Veritabanı başlatılırken beklenmeyen bir hata oluştu.',
        );
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [loadAll]);

  useEffect(() => {
    mountedRef.current = true;
    void bootstrap();

    return () => {
      mountedRef.current = false;
    };
  }, [bootstrap]);

  const updateAppSettings = useCallback(async (patch: UpdateSettingsPatch) => {
    setSettings((prev) => {
      const merged: Settings = { ...prev, ...patch, schemaVersion: 3 };
      if ('lastBackupAt' in patch && patch.lastBackupAt === undefined) {
        delete merged.lastBackupAt;
      }
      return merged;
    });
    if (typeof indexedDB === 'undefined') {
      return;
    }
    try {
      const updated = await updateSettingsRepo(db, patch);
      if (mountedRef.current) {
        setSettings(updated);
      }
    } catch {
      return;
    }
  }, []);

  const markOnboardingDone = useCallback(async () => {
    const nowIso = new Date().toISOString();
    await db.meta.put({
      key: ONBOARDING_META_KEY,
      value: true,
      updatedAt: nowIso,
    });
    if (mountedRef.current) {
      setOnboardingDone(true);
    }
  }, []);

  const dismissTour = useCallback(async () => {
    if (mountedRef.current) {
      setTourDismissed(true);
    }
    if (typeof indexedDB === 'undefined') {
      return;
    }
    try {
      await db.meta.put({
        key: TOUR_DISMISSED_META_KEY,
        value: true,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      return;
    }
  }, []);

  const activeAccounts = useMemo(
    () => accounts.filter((acc) => acc.archived !== true),
    [accounts],
  );

  const value = useMemo<AppDataContextValue>(
    () => ({
      accounts,
      activeAccounts,
      categories,
      transactions,
      deletedTransactions,
      recurringRules,
      assetTrades,
      budgets,
      settings,
      marketPrices,
      marketPricesFetchedAt,
      marketPricesLoading,
      onboardingDone,
      tourDismissed,
      loading,
      error,
      retry: bootstrap,
      refresh: loadAll,
      refreshMarketPrices,
      updateAppSettings,
      markOnboardingDone,
      dismissTour,
    }),
    [
      accounts,
      activeAccounts,
      categories,
      transactions,
      deletedTransactions,
      recurringRules,
      assetTrades,
      budgets,
      settings,
      marketPrices,
      marketPricesFetchedAt,
      marketPricesLoading,
      onboardingDone,
      tourDismissed,
      loading,
      error,
      bootstrap,
      loadAll,
      refreshMarketPrices,
      updateAppSettings,
      markOnboardingDone,
      dismissTour,
    ],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error('useAppData must be used within an AppDataProvider');
  }
  return ctx;
}
