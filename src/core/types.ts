export type Money = number;

export type ISODate = string;

export type YearMonth = string;

export type AccountType = 'cash' | 'bank' | 'credit' | 'investment';

export type CreditCardTheme = 'navy' | 'slate' | 'emerald' | 'crimson' | 'violet';

export interface CreditAccountConfig {
  limit: Money;
  cutoffDay: number;
  dueOffsetDays: number;
  brand?: string;
  last4?: string;
  expiry?: string;
  theme?: CreditCardTheme;
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: 'TRY';
  openingBalance: Money;
  archived?: boolean;
  credit?: CreditAccountConfig;
}

export type CategoryKind = 'expense' | 'income';

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  kind: CategoryKind;
}

export type TransactionType = 'expense' | 'income' | 'transfer';

export interface InstallmentInfo {
  groupId: string;
  index: number;
  count: number;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: Money;
  date: ISODate;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  payee?: string;
  note?: string;
  tags?: string[];
  installment?: InstallmentInfo;
  recurringId?: string;
  assetTradeId?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export type CashbackType = 'percent' | 'fixed';

export interface CashbackConfig {
  type: CashbackType;
  value: number;
  until?: ISODate;
}

export interface RecurringRule {
  id: string;
  kind: CategoryKind;
  name: string;
  amount: Money;
  dayOfMonth: number;
  accountId: string;
  categoryId?: string;
  autoPost: boolean;
  active: boolean;
  cashback?: CashbackConfig;
  startDate: ISODate;
  lastPostedPeriod?: YearMonth;
}

export type AssetSide = 'buy' | 'sell';

export type KnownAssetSymbol = 'XAU_G' | 'USD' | 'EUR' | 'BTC';

export interface AssetTrade {
  id: string;
  symbol: KnownAssetSymbol | (string & {});
  side: AssetSide;
  quantity: string;
  unitPrice: Money;
  date: ISODate;
  cashTxId: string;
}

export interface Budget {
  id: string;
  period: 'monthly';
  categoryId?: string;
  limit: Money;
}

export type ThemeMode = 'light' | 'dark' | 'system';

export interface Settings {
  theme: ThemeMode;
  privacy: boolean;
  lastBackupAt?: string;
  schemaVersion: 3;
}

export type MarketPriceMap = Record<string, Money | null | undefined>;
