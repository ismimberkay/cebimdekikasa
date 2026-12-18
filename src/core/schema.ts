import { z } from 'zod';
import { isValidISODate } from './dates';

const SAFE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const YEAR_MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const POSITIVE_DECIMAL_RE = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;
const CARD_EXPIRY_RE = /^(0[1-9]|1[0-2])\/\d{2}$/;

export const SafeIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(SAFE_ID_RE, 'Invalid identifier format');

export const MoneySchema = z.number().int().finite();

export const NonNegativeMoneySchema = MoneySchema.nonnegative();

export const PositiveMoneySchema = MoneySchema.positive();

export const ISODateSchema = z.string().refine(isValidISODate, {
  message: 'Invalid ISO date (YYYY-MM-DD)',
});

export const YearMonthSchema = z
  .string()
  .regex(YEAR_MONTH_RE, 'Invalid year-month format (YYYY-MM)');

export const ISOTimestampSchema = z
  .string()
  .min(1)
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Invalid ISO timestamp',
  });

export const AccountTypeSchema = z.enum(['cash', 'bank', 'credit', 'investment']);

export const CreditCardThemeSchema = z.enum(['navy', 'slate', 'emerald', 'crimson', 'violet']);

export const CreditAccountConfigSchema = z.object({
  limit: NonNegativeMoneySchema,
  cutoffDay: z.number().int().min(1).max(31),
  dueOffsetDays: z.number().int().min(1).max(60),
  brand: z.string().trim().min(1).max(64).optional(),
  last4: z
    .string()
    .regex(/^\d{4}$/, 'Last 4 digits must be numeric')
    .optional(),
  expiry: z
    .string()
    .trim()
    .regex(CARD_EXPIRY_RE, 'Card expiry must be in MM/YY format with month 01-12')
    .optional(),
  theme: CreditCardThemeSchema.optional(),
});

export const AccountSchema = z.object({
  id: SafeIdSchema,
  name: z.string().trim().min(1).max(120),
  type: AccountTypeSchema,
  currency: z.literal('TRY'),
  openingBalance: MoneySchema,
  archived: z.boolean().optional(),
  credit: CreditAccountConfigSchema.optional(),
});

export const CategoryKindSchema = z.enum(['expense', 'income']);

export const CategorySchema = z.object({
  id: SafeIdSchema,
  name: z.string().trim().min(1).max(80),
  icon: z.string().trim().min(1).max(64),
  color: z.string().trim().min(1).max(32),
  kind: CategoryKindSchema,
});

export const TransactionTypeSchema = z.enum(['expense', 'income', 'transfer']);

export const InstallmentInfoSchema = z
  .object({
    groupId: SafeIdSchema,
    index: z.number().int().min(1),
    count: z.number().int().min(1),
  })
  .refine((val) => val.index <= val.count, {
    message: 'Installment index cannot exceed count',
  });

export const TransactionSchema = z
  .object({
    id: SafeIdSchema,
    type: TransactionTypeSchema,
    amount: NonNegativeMoneySchema,
    date: ISODateSchema,
    accountId: SafeIdSchema,
    toAccountId: SafeIdSchema.optional(),
    categoryId: SafeIdSchema.optional(),
    payee: z.string().trim().max(160).optional(),
    note: z.string().trim().max(500).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    installment: InstallmentInfoSchema.optional(),
    recurringId: SafeIdSchema.optional(),
    assetTradeId: SafeIdSchema.optional(),
    createdAt: ISOTimestampSchema,
    updatedAt: ISOTimestampSchema,
    deletedAt: ISOTimestampSchema.optional(),
  })
  .superRefine((tx, ctx) => {
    if (tx.type === 'transfer') {
      if (!tx.toAccountId) {
        ctx.addIssue({
          code: 'custom',
          path: ['toAccountId'],
          message: 'Transfer transactions require toAccountId',
        });
      } else if (tx.toAccountId === tx.accountId) {
        ctx.addIssue({
          code: 'custom',
          path: ['toAccountId'],
          message: 'Transfer destination account must differ from source account',
        });
      }
    }
  });

export const CashbackTypeSchema = z.enum(['percent', 'fixed']);

export const CashbackConfigSchema = z
  .object({
    type: CashbackTypeSchema,
    value: z.number().finite().nonnegative(),
    until: ISODateSchema.optional(),
  })
  .superRefine((cb, ctx) => {
    if (cb.type === 'percent' && cb.value > 100) {
      ctx.addIssue({
        code: 'custom',
        path: ['value'],
        message: 'Percent cashback cannot exceed 100',
      });
    }
    if (cb.type === 'fixed' && !Number.isInteger(cb.value)) {
      ctx.addIssue({
        code: 'custom',
        path: ['value'],
        message: 'Fixed cashback must be an integer kurus value',
      });
    }
  });

export const RecurringRuleSchema = z.object({
  id: SafeIdSchema,
  kind: CategoryKindSchema,
  name: z.string().trim().min(1).max(120),
  amount: PositiveMoneySchema,
  dayOfMonth: z.number().int().min(1).max(31),
  accountId: SafeIdSchema,
  categoryId: SafeIdSchema.optional(),
  autoPost: z.boolean(),
  active: z.boolean(),
  cashback: CashbackConfigSchema.optional(),
  startDate: ISODateSchema,
  lastPostedPeriod: YearMonthSchema.optional(),
});

export const AssetSideSchema = z.enum(['buy', 'sell']);

export const PositiveDecimalStringSchema = z
  .string()
  .trim()
  .regex(POSITIVE_DECIMAL_RE, 'Quantity must be a positive decimal string')
  .refine((val) => {
    const num = Number(val);
    return Number.isFinite(num) && num > 0;
  }, 'Quantity must be greater than zero');

export const AssetTradeSchema = z.object({
  id: SafeIdSchema,
  symbol: z.string().trim().min(1).max(24).regex(/^[A-Za-z0-9_-]+$/, 'Invalid asset symbol'),
  side: AssetSideSchema,
  quantity: PositiveDecimalStringSchema,
  unitPrice: NonNegativeMoneySchema,
  date: ISODateSchema,
  cashTxId: SafeIdSchema,
});

export const BudgetSchema = z.object({
  id: SafeIdSchema,
  period: z.literal('monthly'),
  categoryId: SafeIdSchema.optional(),
  limit: NonNegativeMoneySchema,
});

export const ThemeModeSchema = z.enum(['light', 'dark', 'system']);

export const SettingsSchema = z.object({
  theme: ThemeModeSchema,
  privacy: z.boolean(),
  lastBackupAt: ISOTimestampSchema.optional(),
  schemaVersion: z.literal(3),
});

export const BackupPayloadV3Schema = z.object({
  schemaVersion: z.literal(3),
  exportedAt: ISOTimestampSchema,
  accounts: z.array(AccountSchema),
  categories: z.array(CategorySchema),
  transactions: z.array(TransactionSchema),
  recurringRules: z.array(RecurringRuleSchema),
  assetTrades: z.array(AssetTradeSchema),
  budgets: z.array(BudgetSchema),
  settings: SettingsSchema,
});

export type BackupPayloadV3 = z.infer<typeof BackupPayloadV3Schema>;

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; errors: string[] };

export function validateBackupV3(raw: unknown): ValidationResult<BackupPayloadV3> {
  const result = BackupPayloadV3Schema.safeParse(raw);
  if (result.success) {
    return { ok: true, data: result.data };
  }
  const errors = result.error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : 'root';
    return `${path}: ${issue.message}`;
  });
  return { ok: false, errors };
}
