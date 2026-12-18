import { describe, expect, it } from 'vitest';
import type { AssetTrade } from '../core/types';
import { calculatePortfolio, canSell } from './portfolio';

function makeTrade(
  overrides: Partial<AssetTrade> & Pick<AssetTrade, 'id' | 'symbol' | 'side' | 'quantity' | 'unitPrice' | 'date'>,
): AssetTrade {
  return {
    cashTxId: `tx-${overrides.id}`,
    ...overrides,
  };
}

describe('calculatePortfolio', () => {
  it('computes weighted average cost across multiple buys and preserves avg cost on partial sell', () => {
    const trades: AssetTrade[] = [
      makeTrade({ id: '2', symbol: 'XAU_G', side: 'buy', quantity: '2', unitPrice: 300000, date: '2025-02-01' }),
      makeTrade({ id: '1', symbol: 'XAU_G', side: 'buy', quantity: '2', unitPrice: 200000, date: '2025-01-01' }),
      makeTrade({ id: '3', symbol: 'XAU_G', side: 'sell', quantity: '1', unitPrice: 350000, date: '2025-03-01' }),
    ];

    const summary = calculatePortfolio(trades, { XAU_G: 400000 });
    expect(summary.positions).toHaveLength(1);
    const pos = summary.positions[0]!;
    expect(pos.quantity).toBe(3);
    expect(pos.averageUnitCost).toBe(250000);
    expect(pos.totalCost).toBe(750000);
    expect(pos.realizedPnL).toBe(100000);
    expect(pos.currentValue).toBe(1200000);
    expect(pos.unrealizedPnL).toBe(450000);
    expect(summary.totalCurrentValue).toBe(1200000);
    expect(summary.totalUnrealizedPnL).toBe(450000);
    expect(summary.totalRealizedPnL).toBe(100000);
  });

  it('resets cost basis on full sell and handles subsequent re-buy', () => {
    const trades: AssetTrade[] = [
      makeTrade({ id: '1', symbol: 'USD', side: 'buy', quantity: '100', unitPrice: 3000, date: '2025-01-01' }),
      makeTrade({ id: '2', symbol: 'USD', side: 'sell', quantity: '100', unitPrice: 3500, date: '2025-02-01' }),
      makeTrade({ id: '3', symbol: 'USD', side: 'buy', quantity: '50', unitPrice: 3800, date: '2025-03-01' }),
    ];

    const summary = calculatePortfolio(trades, { USD: 4000 });
    const pos = summary.positions[0]!;
    expect(pos.quantity).toBe(50);
    expect(pos.averageUnitCost).toBe(3800);
    expect(pos.totalCost).toBe(190000);
    expect(pos.realizedPnL).toBe(50000);
    expect(pos.currentValue).toBe(200000);
    expect(pos.unrealizedPnL).toBe(10000);
  });

  it('returns null (not 0) for valuation and unrealized PnL when market price is missing or null (Y14)', () => {
    const trades: AssetTrade[] = [
      makeTrade({ id: '1', symbol: 'BTC', side: 'buy', quantity: '0.125', unitPrice: 200000000, date: '2025-01-01' }),
      makeTrade({ id: '2', symbol: 'EUR', side: 'buy', quantity: '10', unitPrice: 3800, date: '2025-01-02' }),
    ];

    const summary = calculatePortfolio(trades, { BTC: null, EUR: 4000 });
    const btc = summary.positions.find((p) => p.symbol === 'BTC')!;
    const eur = summary.positions.find((p) => p.symbol === 'EUR')!;

    expect(btc.quantity).toBeCloseTo(0.125);
    expect(btc.totalCost).toBe(25000000);
    expect(btc.marketPrice).toBeNull();
    expect(btc.currentValue).toBeNull();
    expect(btc.unrealizedPnL).toBeNull();

    expect(eur.currentValue).toBe(40000);
    expect(eur.unrealizedPnL).toBe(2000);

    expect(summary.totalCurrentValue).toBeNull();
    expect(summary.totalUnrealizedPnL).toBeNull();

    const missingPrice = calculatePortfolio([trades[0]!], {});
    expect(missingPrice.positions[0]?.marketPrice).toBeNull();
    expect(missingPrice.positions[0]?.currentValue).toBeNull();
    expect(missingPrice.totalCurrentValue).toBeNull();
  });

  it('handles decimal quantities, closed positions without market price, and ignores invalid quantities', () => {
    const trades: AssetTrade[] = [
      makeTrade({ id: '1', symbol: 'XAU_G', side: 'buy', quantity: '0.5', unitPrice: 300000, date: '2025-01-01' }),
      makeTrade({ id: '2', symbol: 'XAU_G', side: 'buy', quantity: '0.25', unitPrice: 360000, date: '2025-01-05' }),
      makeTrade({ id: '3', symbol: 'XAU_G', side: 'sell', quantity: '0.75', unitPrice: 400000, date: '2025-02-01' }),
      makeTrade({ id: '4', symbol: 'USD', side: 'buy', quantity: '0', unitPrice: 3500, date: '2025-01-01' }),
      makeTrade({ id: '5', symbol: 'USD', side: 'buy', quantity: '-5', unitPrice: 3500, date: '2025-01-01' }),
      makeTrade({ id: '6', symbol: 'USD', side: 'buy', quantity: 'abc', unitPrice: 3500, date: '2025-01-01' }),
    ];

    const summary = calculatePortfolio(trades, {});
    expect(summary.positions).toHaveLength(1);
    const pos = summary.positions[0]!;
    expect(pos.quantity).toBe(0);
    expect(pos.totalCost).toBe(0);
    expect(pos.averageUnitCost).toBe(0);
    expect(pos.currentValue).toBe(0);
    expect(pos.realizedPnL).toBe(60000);
    expect(summary.totalCurrentValue).toBe(0);
  });
});

describe('canSell', () => {
  it('prevents selling more than held quantity including decimal amounts (O15)', () => {
    const trades: AssetTrade[] = [
      makeTrade({ id: '1', symbol: 'BTC', side: 'buy', quantity: '0.5', unitPrice: 100000000, date: '2025-01-01' }),
      makeTrade({ id: '2', symbol: 'BTC', side: 'sell', quantity: '0.125', unitPrice: 110000000, date: '2025-01-10' }),
      makeTrade({ id: '3', symbol: 'BTC', side: 'buy', quantity: 'invalid', unitPrice: 100, date: '2025-01-11' }),
      makeTrade({ id: '4', symbol: 'USD', side: 'buy', quantity: '100', unitPrice: 3500, date: '2025-01-01' }),
    ];

    expect(canSell(trades, 'BTC', '0.375')).toBe(true);
    expect(canSell(trades, 'BTC', 0.25)).toBe(true);
    expect(canSell(trades, 'BTC', '0.376')).toBe(false);
    expect(canSell(trades, 'EUR', '1')).toBe(false);
    expect(canSell(trades, 'BTC', '0')).toBe(false);
    expect(canSell(trades, 'BTC', '-0.1')).toBe(false);
    expect(canSell(trades, 'BTC', 'abc')).toBe(false);
  });

  it('processes same-day buy before sell even when sell appears first in input', () => {
    const trades: AssetTrade[] = [
      makeTrade({ id: 's1', symbol: 'XAU_G', side: 'sell', quantity: '1', unitPrice: 350000, date: '2025-03-01' }),
      makeTrade({ id: 'b1', symbol: 'XAU_G', side: 'buy', quantity: '2', unitPrice: 300000, date: '2025-03-01' }),
    ];

    const summary = calculatePortfolio(trades, { XAU_G: 400000 });
    const pos = summary.positions[0]!;
    expect(pos.quantity).toBe(1);
    expect(pos.averageUnitCost).toBe(300000);
    expect(pos.totalCost).toBe(300000);
    expect(pos.realizedPnL).toBe(50000);
    expect(canSell(trades, 'XAU_G', '1')).toBe(true);
    expect(canSell(trades, 'XAU_G', '1.5')).toBe(false);
  });

  it('treats zero and negative marketPrices as missing (null) in positions and summary (Y14)', () => {
    const trades: AssetTrade[] = [
      makeTrade({ id: '1', symbol: 'BTC', side: 'buy', quantity: '1', unitPrice: 100000, date: '2025-01-01' }),
      makeTrade({ id: '2', symbol: 'ETH', side: 'buy', quantity: '2', unitPrice: 50000, date: '2025-01-01' }),
    ];

    const summary = calculatePortfolio(trades, { BTC: 0, ETH: -100 });
    for (const pos of summary.positions) {
      expect(pos.marketPrice).toBeNull();
      expect(pos.currentValue).toBeNull();
      expect(pos.unrealizedPnL).toBeNull();
    }
    expect(summary.totalCurrentValue).toBeNull();
    expect(summary.totalUnrealizedPnL).toBeNull();
  });

  it('ignores trades with NaN or negative unitPrice so totals are not poisoned', () => {
    const trades: AssetTrade[] = [
      makeTrade({ id: '1', symbol: 'USD', side: 'buy', quantity: '10', unitPrice: 3500, date: '2025-01-01' }),
      makeTrade({ id: '2', symbol: 'USD', side: 'buy', quantity: '5', unitPrice: Number.NaN, date: '2025-01-02' }),
      makeTrade({ id: '3', symbol: 'USD', side: 'buy', quantity: '5', unitPrice: -1000, date: '2025-01-03' }),
    ];

    const summary = calculatePortfolio(trades, { USD: 4000 });
    const pos = summary.positions[0]!;
    expect(pos.quantity).toBe(10);
    expect(pos.totalCost).toBe(35000);
    expect(pos.currentValue).toBe(40000);
    expect(pos.unrealizedPnL).toBe(5000);
    expect(summary.totalCost).toBe(35000);
    expect(summary.totalCurrentValue).toBe(40000);
    expect(summary.totalUnrealizedPnL).toBe(5000);
  });
});
