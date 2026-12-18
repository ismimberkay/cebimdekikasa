import { compareISODate } from '../core/dates';
import type { Account, ISODate, Money, Transaction } from '../core/types';

export interface PeriodCashflow {
  income: Money;
  expense: Money;
  net: Money;
}

export function calculateAccountBalance(
  account: Account,
  transactions: readonly Transaction[],
  upToDate?: ISODate,
): Money {
  let balance = account.openingBalance;

  for (const tx of transactions) {
    if (tx.deletedAt !== undefined) {
      continue;
    }
    if (upToDate !== undefined && compareISODate(tx.date, upToDate) > 0) {
      continue;
    }

    if (tx.type === 'expense') {
      if (tx.accountId === account.id) {
        balance -= tx.amount;
      }
    } else if (tx.type === 'income') {
      if (tx.accountId === account.id) {
        balance += tx.amount;
      }
    } else if (tx.type === 'transfer') {
      if (tx.accountId === account.id) {
        balance -= tx.amount;
      }
      if (tx.toAccountId === account.id) {
        balance += tx.amount;
      }
    }
  }

  return balance;
}

export function calculateNetWorth(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  assetValuation: Money = 0,
  upToDate?: ISODate,
): Money {
  let total = assetValuation;
  for (const account of accounts) {
    total += calculateAccountBalance(account, transactions, upToDate);
  }
  return total;
}

export function calculatePeriodCashflow(
  transactions: readonly Transaction[],
  startDate: ISODate,
  endDate: ISODate,
): PeriodCashflow {
  let income = 0;
  let expense = 0;

  for (const tx of transactions) {
    if (tx.deletedAt !== undefined) {
      continue;
    }
    if (tx.type === 'transfer') {
      continue;
    }
    if (tx.assetTradeId !== undefined) {
      continue;
    }
    if (compareISODate(tx.date, startDate) < 0 || compareISODate(tx.date, endDate) > 0) {
      continue;
    }

    if (tx.type === 'income') {
      income += tx.amount;
    } else if (tx.type === 'expense') {
      expense += tx.amount;
    }
  }

  return {
    income,
    expense,
    net: income - expense,
  };
}
