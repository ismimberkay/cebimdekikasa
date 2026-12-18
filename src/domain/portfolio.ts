import { compareISODate } from '../core/dates';
import type { AssetTrade, MarketPriceMap, Money } from '../core/types';

export interface AssetPosition {
  symbol: string;
  quantity: number;
  totalCost: Money;
  averageUnitCost: Money;
  marketPrice: Money | null;
  currentValue: Money | null;
  realizedPnL: Money;
  unrealizedPnL: Money | null;
}

export interface PortfolioSummary {
  positions: AssetPosition[];
  totalCost: Money;
  totalCurrentValue: Money | null;
  totalRealizedPnL: Money;
  totalUnrealizedPnL: Money | null;
}

export interface PortfolioHistoryPoint {
  date: string;
  label: string;
  value: Money;
  isCurrentValue?: boolean;
}

const QTY_EPSILON = 1e-9;

function parseQuantity(raw: string | number): number {
  const value = typeof raw === 'number' ? raw : Number(raw.trim());
  if (!Number.isFinite(value) || value <= 0) {
    return Number.NaN;
  }
  return value;
}

interface SymbolAccumulator {
  quantity: number;
  totalCost: Money;
  realizedPnL: Money;
}

function compareTrades(a: AssetTrade, b: AssetTrade): number {
  const dateCmp = compareISODate(a.date, b.date);
  if (dateCmp !== 0) {
    return dateCmp;
  }
  if (a.side === b.side) {
    return 0;
  }
  return a.side === 'buy' ? -1 : 1;
}

export function calculatePortfolio(
  trades: readonly AssetTrade[],
  marketPrices: MarketPriceMap,
): PortfolioSummary {
  const sorted = [...trades].sort(compareTrades);
  const map = new Map<string, SymbolAccumulator>();

  for (const trade of sorted) {
    const qty = parseQuantity(trade.quantity);
    if (!Number.isFinite(qty) || !Number.isFinite(trade.unitPrice) || trade.unitPrice < 0) {
      continue;
    }

    let acc = map.get(trade.symbol);
    if (!acc) {
      acc = { quantity: 0, totalCost: 0, realizedPnL: 0 };
      map.set(trade.symbol, acc);
    }

    if (trade.side === 'buy') {
      acc.quantity += qty;
      acc.totalCost += Math.round(qty * trade.unitPrice);
    } else {
      const sellQty = Math.min(qty, acc.quantity);
      const avgCost = acc.quantity > QTY_EPSILON ? acc.totalCost / acc.quantity : 0;
      const costBasisSold = Math.round(sellQty * avgCost);
      const proceeds = Math.round(sellQty * trade.unitPrice);
      acc.realizedPnL += proceeds - costBasisSold;
      acc.quantity -= sellQty;
      if (acc.quantity <= QTY_EPSILON) {
        acc.quantity = 0;
        acc.totalCost = 0;
      } else {
        acc.totalCost = Math.max(0, acc.totalCost - costBasisSold);
      }
    }
  }

  const positions: AssetPosition[] = [];
  let totalCost = 0;
  let totalRealizedPnL = 0;
  let totalCurrentValueSum = 0;
  let allOpenPriced = true;

  for (const [symbol, acc] of map.entries()) {
    const rawPrice = marketPrices[symbol];
    const marketPrice =
      typeof rawPrice === 'number' && Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : null;

    const averageUnitCost =
      acc.quantity > QTY_EPSILON ? Math.round(acc.totalCost / acc.quantity) : 0;

    const currentValue =
      acc.quantity <= QTY_EPSILON
        ? 0
        : marketPrice !== null
          ? Math.round(acc.quantity * marketPrice)
          : null;

    const unrealizedPnL = currentValue !== null ? currentValue - acc.totalCost : null;

    if (acc.quantity > QTY_EPSILON) {
      if (currentValue === null) {
        allOpenPriced = false;
      } else {
        totalCurrentValueSum += currentValue;
      }
    }

    totalCost += acc.totalCost;
    totalRealizedPnL += acc.realizedPnL;

    positions.push({
      symbol,
      quantity: acc.quantity,
      totalCost: acc.totalCost,
      averageUnitCost,
      marketPrice,
      currentValue,
      realizedPnL: acc.realizedPnL,
      unrealizedPnL,
    });
  }

  const totalCurrentValue = allOpenPriced ? totalCurrentValueSum : null;
  const totalUnrealizedPnL = totalCurrentValue !== null ? totalCurrentValue - totalCost : null;

  return {
    positions,
    totalCost,
    totalCurrentValue,
    totalRealizedPnL,
    totalUnrealizedPnL,
  };
}

export function canSell(
  trades: readonly AssetTrade[],
  symbol: string,
  quantity: string | number,
): boolean {
  const sellQty = parseQuantity(quantity);
  if (!Number.isFinite(sellQty)) {
    return false;
  }

  const sorted = trades.filter((t) => t.symbol === symbol).sort(compareTrades);

  let held = 0;
  for (const trade of sorted) {
    const qty = parseQuantity(trade.quantity);
    if (!Number.isFinite(qty) || !Number.isFinite(trade.unitPrice) || trade.unitPrice < 0) {
      continue;
    }
    if (trade.side === 'buy') {
      held += qty;
    } else {
      held = Math.max(0, held - qty);
    }
  }

  return held + QTY_EPSILON >= sellQty;
}

function formatShortDateTR(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) {
    return iso;
  }
  return `${parts[2]}.${parts[1]}`;
}

export function buildPortfolioCostHistory(
  trades: readonly AssetTrade[],
  currentMarketValue: Money | null,
): PortfolioHistoryPoint[] {
  const sorted = [...trades].sort(compareTrades);
  const map = new Map<string, { quantity: number; totalCost: Money }>();
  const points: PortfolioHistoryPoint[] = [];

  for (const trade of sorted) {
    const qty = parseQuantity(trade.quantity);
    if (!Number.isFinite(qty) || !Number.isFinite(trade.unitPrice) || trade.unitPrice < 0) {
      continue;
    }

    let acc = map.get(trade.symbol);
    if (!acc) {
      acc = { quantity: 0, totalCost: 0 };
      map.set(trade.symbol, acc);
    }

    if (trade.side === 'buy') {
      acc.quantity += qty;
      acc.totalCost += Math.round(qty * trade.unitPrice);
    } else {
      const sellQty = Math.min(qty, acc.quantity);
      const avgCost = acc.quantity > QTY_EPSILON ? acc.totalCost / acc.quantity : 0;
      const costBasisSold = Math.round(sellQty * avgCost);
      acc.quantity -= sellQty;
      if (acc.quantity <= QTY_EPSILON) {
        acc.quantity = 0;
        acc.totalCost = 0;
      } else {
        acc.totalCost = Math.max(0, acc.totalCost - costBasisSold);
      }
    }

    let runningCost = 0;
    for (const item of map.values()) {
      runningCost += item.totalCost;
    }

    const lastPoint = points[points.length - 1];
    if (lastPoint && lastPoint.date === trade.date) {
      lastPoint.value = runningCost;
    } else {
      points.push({
        date: trade.date,
        label: formatShortDateTR(trade.date),
        value: runningCost,
      });
    }
  }

  const hasOpenPosition = Array.from(map.values()).some((item) => item.quantity > QTY_EPSILON);
  if (points.length > 0 && hasOpenPosition && currentMarketValue !== null) {
    points.push({
      date: 'current',
      label: 'Güncel',
      value: currentMarketValue,
      isCurrentValue: true,
    });
  }

  return points;
}
