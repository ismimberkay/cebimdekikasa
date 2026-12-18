import { toKurus } from '../core/money';
import type { KnownAssetSymbol, Money } from '../core/types';
import type { CebimdekiKasaDB } from '../data/db';

export type MarketPricesRecord = Record<KnownAssetSymbol, Money | null>;

export interface MarketPricesResult {
  prices: MarketPricesRecord;
  fetchedAt: number;
  fromCache: boolean;
  errors: string[];
}

export interface FetchMarketPricesOptions {
  fetchImpl?: typeof fetch;
  ttlMs?: number;
  nowMs?: number;
  timeoutMs?: number;
  forceRefresh?: boolean;
  db?: CebimdekiKasaDB;
}

interface MarketCacheEntry {
  prices: MarketPricesRecord;
  fetchedAt: number;
}

interface CoinGeckoPayload {
  tether?: { try?: unknown };
  bitcoin?: { try?: unknown };
  'pax-gold'?: { try?: unknown };
}

interface FrankfurterPayload {
  rates?: { TRY?: unknown };
}

export const DEFAULT_MARKET_CACHE_TTL_MS = 15 * 60 * 1000;
export const DEFAULT_FETCH_TIMEOUT_MS = 8000;
export const MARKET_CACHE_META_KEY = 'marketCache';

const GRAMS_PER_TROY_OUNCE = 31.1034768;
const COINGECKO_URL =
  'https://api.coingecko.com/api/v3/simple/price?ids=tether,pax-gold,bitcoin&vs_currencies=try';
const FRANKFURTER_URL = 'https://api.frankfurter.app/latest?from=EUR&to=TRY';

let memoryCache: MarketCacheEntry | null = null;

function toPositiveKurus(raw: unknown): Money | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) {
    return null;
  }
  const kurus = toKurus(raw);
  return Number.isInteger(kurus) && kurus > 0 ? kurus : null;
}

function isValidCacheEntry(value: unknown): value is MarketCacheEntry {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const rec = value as Record<string, unknown>;
  if (typeof rec['fetchedAt'] !== 'number' || !Number.isFinite(rec['fetchedAt'])) {
    return false;
  }
  if (typeof rec['prices'] !== 'object' || rec['prices'] === null) {
    return false;
  }
  const prices = rec['prices'] as Record<string, unknown>;
  for (const key of ['USD', 'EUR', 'XAU_G', 'BTC']) {
    const v = prices[key];
    if (v !== null && (typeof v !== 'number' || !Number.isInteger(v) || v <= 0)) {
      return false;
    }
  }
  return true;
}

function emptyPrices(): MarketPricesRecord {
  return {
    USD: null,
    EUR: null,
    XAU_G: null,
    BTC: null,
  };
}

async function readCache(db?: CebimdekiKasaDB): Promise<MarketCacheEntry | null> {
  if (db) {
    const row = await db.meta.get(MARKET_CACHE_META_KEY);
    if (row && isValidCacheEntry(row.value)) {
      return row.value;
    }
    return null;
  }
  return memoryCache;
}

async function writeCache(entry: MarketCacheEntry, db?: CebimdekiKasaDB): Promise<void> {
  if (db) {
    await db.meta.put({
      key: MARKET_CACHE_META_KEY,
      value: entry,
      updatedAt: new Date(entry.fetchedAt).toISOString(),
    });
    return;
  }
  memoryCache = entry;
}

export function clearMarketPriceCache(): void {
  memoryCache = null;
}

async function fetchJson<T>(
  url: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${url}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchMarketPrices(
  options: FetchMarketPricesOptions = {},
): Promise<MarketPricesResult> {
  const ttlMs = options.ttlMs ?? DEFAULT_MARKET_CACHE_TTL_MS;
  const nowMs = options.nowMs ?? Date.now();
  const timeoutMs = options.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const forceRefresh = options.forceRefresh ?? false;

  if (!forceRefresh) {
    const cached = await readCache(options.db);
    if (cached && nowMs - cached.fetchedAt >= 0 && nowMs - cached.fetchedAt < ttlMs) {
      return {
        prices: { ...cached.prices },
        fetchedAt: cached.fetchedAt,
        fromCache: true,
        errors: [],
      };
    }
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return {
      prices: emptyPrices(),
      fetchedAt: nowMs,
      fromCache: false,
      errors: ['Fetch API is not available'],
    };
  }

  const prices = emptyPrices();
  const errors: string[] = [];

  const [cgResult, ffResult] = await Promise.allSettled([
    fetchJson<CoinGeckoPayload>(COINGECKO_URL, fetchImpl, timeoutMs),
    fetchJson<FrankfurterPayload>(FRANKFURTER_URL, fetchImpl, timeoutMs),
  ]);

  if (cgResult.status === 'fulfilled') {
    const data = cgResult.value;
    prices.USD = toPositiveKurus(data?.tether?.try);
    prices.BTC = toPositiveKurus(data?.bitcoin?.try);
    const paxgTry = data?.['pax-gold']?.try;
    prices.XAU_G =
      typeof paxgTry === 'number' && Number.isFinite(paxgTry) && paxgTry > 0
        ? toPositiveKurus(paxgTry / GRAMS_PER_TROY_OUNCE)
        : null;
  } else {
    errors.push(
      `CoinGecko fetch failed: ${cgResult.reason instanceof Error ? cgResult.reason.message : String(cgResult.reason)}`,
    );
  }

  if (ffResult.status === 'fulfilled') {
    prices.EUR = toPositiveKurus(ffResult.value?.rates?.TRY);
  } else {
    errors.push(
      `Frankfurter fetch failed: ${ffResult.reason instanceof Error ? ffResult.reason.message : String(ffResult.reason)}`,
    );
  }

  const hasAnyPrice =
    prices.USD !== null || prices.EUR !== null || prices.XAU_G !== null || prices.BTC !== null;

  if (hasAnyPrice) {
    await writeCache({ prices: { ...prices }, fetchedAt: nowMs }, options.db);
  }

  return {
    prices,
    fetchedAt: nowMs,
    fromCache: false,
    errors,
  };
}
