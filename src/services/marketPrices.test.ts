import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDatabase, type CebimdekiKasaDB } from '../data/db';
import {
  DEFAULT_MARKET_CACHE_TTL_MS,
  clearMarketPriceCache,
  fetchMarketPrices,
} from './marketPrices';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

let dbCounter = 0;

function makeIsolatedDb(): CebimdekiKasaDB {
  dbCounter += 1;
  return createDatabase(`test_mkt_${Date.now()}_${dbCounter}_${Math.random().toString(36).slice(2)}`);
}

describe('fetchMarketPrices', () => {
  beforeEach(() => {
    clearMarketPriceCache();
  });

  afterEach(() => {
    clearMarketPriceCache();
  });

  it('fetches and converts USD, EUR, XAU_G, and BTC to integer kurus', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes('coingecko')) {
        return jsonResponse({
          tether: { try: 38.5 },
          bitcoin: { try: 3450000.25 },
          'pax-gold': { try: 124413.9072 },
        });
      }
      return jsonResponse({ rates: { TRY: 41.2 } });
    });

    const nowMs = 1_700_000_000_000;
    const result = await fetchMarketPrices({ fetchImpl: fetchMock, nowMs });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.fromCache).toBe(false);
    expect(result.errors).toEqual([]);
    expect(result.fetchedAt).toBe(nowMs);
    expect(result.prices.USD).toBe(3850);
    expect(result.prices.EUR).toBe(4120);
    expect(result.prices.XAU_G).toBe(400000);
    expect(result.prices.BTC).toBe(345000025);
  });

  it('handles partial API failure via Promise.allSettled and sets only failed source to null (Y14)', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes('coingecko')) {
        return new Response('Service Unavailable', { status: 503 });
      }
      return jsonResponse({ rates: { TRY: 42.1 } });
    });

    const res1 = await fetchMarketPrices({ fetchImpl: fetchMock, nowMs: 1_700_000_000_000 });
    expect(res1.prices.EUR).toBe(4210);
    expect(res1.prices.USD).toBeNull();
    expect(res1.prices.XAU_G).toBeNull();
    expect(res1.prices.BTC).toBeNull();
    expect(res1.errors).toHaveLength(1);

    clearMarketPriceCache();

    const fetchMock2 = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes('coingecko')) {
        return jsonResponse({
          tether: { try: 39.0 },
          bitcoin: { try: 3000000 },
          'pax-gold': { try: 93310.4304 },
        });
      }
      throw new Error('Network down');
    });

    const res2 = await fetchMarketPrices({ fetchImpl: fetchMock2, nowMs: 1_700_000_000_000 });
    expect(res2.prices.USD).toBe(3900);
    expect(res2.prices.BTC).toBe(300000000);
    expect(res2.prices.XAU_G).toBe(300000);
    expect(res2.prices.EUR).toBeNull();
    expect(res2.errors).toHaveLength(1);
  });

  it('uses 15-minute TTL memory cache and refreshes after TTL expires or with forceRefresh', async () => {
    let callCount = 0;
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      callCount += 1;
      const url = String(input);
      if (url.includes('coingecko')) {
        return jsonResponse({
          tether: { try: 38 + callCount },
          bitcoin: { try: 3000000 },
          'pax-gold': { try: 93310.4304 },
        });
      }
      return jsonResponse({ rates: { TRY: 41.0 } });
    });

    const t0 = 1_700_000_000_000;
    const first = await fetchMarketPrices({ fetchImpl: fetchMock, nowMs: t0 });
    expect(first.fromCache).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const cached = await fetchMarketPrices({
      fetchImpl: fetchMock,
      nowMs: t0 + DEFAULT_MARKET_CACHE_TTL_MS - 1000,
    });
    expect(cached.fromCache).toBe(true);
    expect(cached.prices).toEqual(first.prices);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const expired = await fetchMarketPrices({
      fetchImpl: fetchMock,
      nowMs: t0 + DEFAULT_MARKET_CACHE_TTL_MS,
    });
    expect(expired.fromCache).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(4);

    const forced = await fetchMarketPrices({
      fetchImpl: fetchMock,
      nowMs: t0 + DEFAULT_MARKET_CACHE_TTL_MS + 1000,
      forceRefresh: true,
    });
    expect(forced.fromCache).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it('persists and reads TTL cache from IndexedDB meta table when db is provided', async () => {
    const db = makeIsolatedDb();
    try {
      const fetchMock = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url.includes('coingecko')) {
          return jsonResponse({
            tether: { try: 38.0 },
            bitcoin: { try: 3100000 },
            'pax-gold': { try: 93310.4304 },
          });
        }
        return jsonResponse({ rates: { TRY: 40.5 } });
      });

      const t0 = 1_700_000_000_000;
      const first = await fetchMarketPrices({ fetchImpl: fetchMock, nowMs: t0, db });
      expect(first.fromCache).toBe(false);
      expect(fetchMock).toHaveBeenCalledTimes(2);

      clearMarketPriceCache();

      const fromDbCache = await fetchMarketPrices({
        fetchImpl: fetchMock,
        nowMs: t0 + 5 * 60 * 1000,
        db,
      });
      expect(fromDbCache.fromCache).toBe(true);
      expect(fromDbCache.prices).toEqual(first.prices);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      await db.delete();
    }
  });

  it('returns all null (not 0) when all sources fail and does not cache empty results', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      throw new Error('Offline');
    });

    const t0 = 1_700_000_000_000;
    const first = await fetchMarketPrices({ fetchImpl: fetchMock, nowMs: t0 });
    expect(first.fromCache).toBe(false);
    expect(first.prices).toEqual({ USD: null, EUR: null, XAU_G: null, BTC: null });
    expect(first.errors).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const second = await fetchMarketPrices({ fetchImpl: fetchMock, nowMs: t0 + 1000 });
    expect(second.fromCache).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('aborts hung requests when timeoutMs is exceeded and returns null prices', async () => {
    const fetchMock = vi.fn<typeof fetch>((_input, init) => {
      return new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        if (signal) {
          signal.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        }
      });
    });

    const result = await fetchMarketPrices({
      fetchImpl: fetchMock,
      timeoutMs: 25,
      nowMs: 1_700_000_000_000,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.fromCache).toBe(false);
    expect(result.prices).toEqual({ USD: null, EUR: null, XAU_G: null, BTC: null });
    expect(result.errors).toHaveLength(2);
  });
});
