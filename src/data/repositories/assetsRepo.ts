import { compareISODate } from '../../core/dates';
import { createId } from '../../core/ids';
import { AssetTradeSchema, TransactionSchema } from '../../core/schema';
import type {
  AssetSide,
  AssetTrade,
  ISODate,
  KnownAssetSymbol,
  Money,
  Transaction,
} from '../../core/types';
import { canSell } from '../../domain/portfolio';
import type { CebimdekiKasaDB } from '../db';

export interface AddAssetTradeInput {
  id?: string;
  symbol: KnownAssetSymbol | (string & {});
  side: AssetSide;
  quantity: string;
  unitPrice: Money;
  date: ISODate;
  cashAccountId: string;
  note?: string;
  nowIso?: string;
}

export interface AddAssetTradeResult {
  trade: AssetTrade;
  cashTx: Transaction;
}

export async function listTrades(db: CebimdekiKasaDB, symbol?: string): Promise<AssetTrade[]> {
  const rows =
    symbol !== undefined
      ? await db.assetTrades.where('symbol').equals(symbol).toArray()
      : await db.assetTrades.toArray();

  return rows.sort((a, b) => {
    const dateCmp = compareISODate(b.date, a.date);
    if (dateCmp !== 0) {
      return dateCmp;
    }
    return b.id.localeCompare(a.id);
  });
}

export async function addTrade(
  db: CebimdekiKasaDB,
  input: AddAssetTradeInput,
): Promise<AddAssetTradeResult> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const tradeId = input.id ?? createId();
  const cashTxId = createId();

  return db.transaction('rw', [db.assetTrades, db.transactions], async () => {
    const tradeCandidate: AssetTrade = {
      id: tradeId,
      symbol: input.symbol.trim(),
      side: input.side,
      quantity: input.quantity.trim(),
      unitPrice: input.unitPrice,
      date: input.date,
      cashTxId,
    };

    const validatedTrade = AssetTradeSchema.parse(tradeCandidate);

    if (validatedTrade.side === 'sell') {
      const existingSymbolTrades = await db.assetTrades
        .where('symbol')
        .equals(validatedTrade.symbol)
        .toArray();
      if (!canSell(existingSymbolTrades, validatedTrade.symbol, validatedTrade.quantity)) {
        throw new Error(
          `Insufficient holdings to sell ${validatedTrade.quantity} of ${validatedTrade.symbol}`,
        );
      }
    }

    const totalCashAmount = Math.round(Number(validatedTrade.quantity) * validatedTrade.unitPrice);

    const cashTxCandidate: Transaction = {
      id: cashTxId,
      type: validatedTrade.side === 'buy' ? 'expense' : 'income',
      amount: totalCashAmount,
      date: validatedTrade.date,
      accountId: input.cashAccountId,
      payee: `${validatedTrade.symbol} ${validatedTrade.side === 'buy' ? 'Alım' : 'Satım'}`,
      ...(input.note !== undefined ? { note: input.note } : {}),
      assetTradeId: validatedTrade.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const validatedCashTx = TransactionSchema.parse(cashTxCandidate);

    await db.assetTrades.add(validatedTrade);
    await db.transactions.add(validatedCashTx);

    return {
      trade: validatedTrade,
      cashTx: validatedCashTx,
    };
  });
}

export async function removeTrade(db: CebimdekiKasaDB, tradeId: string): Promise<void> {
  await db.transaction('rw', [db.assetTrades, db.transactions], async () => {
    const trade = await db.assetTrades.get(tradeId);
    if (!trade) {
      return;
    }

    await db.assetTrades.delete(tradeId);
    await db.transactions.delete(trade.cashTxId);

    const linkedTxs = await db.transactions.where('assetTradeId').equals(tradeId).toArray();
    if (linkedTxs.length > 0) {
      await db.transactions.bulkDelete(linkedTxs.map((tx) => tx.id));
    }
  });
}
