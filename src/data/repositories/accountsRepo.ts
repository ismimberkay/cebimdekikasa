import { createId } from '../../core/ids';
import { AccountSchema } from '../../core/schema';
import type { Account, AccountType, CreditAccountConfig, Money } from '../../core/types';
import type { CebimdekiKasaDB } from '../db';

export interface ListAccountsOptions {
  includeArchived?: boolean;
  type?: AccountType;
}

export interface CreateAccountInput {
  id?: string;
  name: string;
  type: AccountType;
  openingBalance?: Money;
  archived?: boolean;
  credit?: CreditAccountConfig;
}

export interface UpdateAccountPatch {
  name?: string;
  type?: AccountType;
  openingBalance?: Money;
  archived?: boolean;
  credit?: CreditAccountConfig;
}

function normalizeName(name: string): string {
  return name.trim().toLocaleLowerCase('tr-TR');
}

export async function listAccounts(
  db: CebimdekiKasaDB,
  options: ListAccountsOptions = {},
): Promise<Account[]> {
  const all = await db.accounts.toArray();
  return all.filter((acc) => {
    if (!options.includeArchived && acc.archived === true) {
      return false;
    }
    if (options.type !== undefined && acc.type !== options.type) {
      return false;
    }
    return true;
  });
}

export async function getAccount(db: CebimdekiKasaDB, id: string): Promise<Account | undefined> {
  return db.accounts.get(id);
}

export async function createAccount(
  db: CebimdekiKasaDB,
  input: CreateAccountInput,
): Promise<Account> {
  const candidate: Account = {
    id: input.id ?? createId(),
    name: input.name.trim(),
    type: input.type,
    currency: 'TRY',
    openingBalance: input.openingBalance ?? 0,
    ...(input.archived !== undefined ? { archived: input.archived } : {}),
    ...(input.credit !== undefined ? { credit: input.credit } : {}),
  };

  const validated = AccountSchema.parse(candidate);

  await db.transaction('rw', db.accounts, async () => {
    const existing = await db.accounts.toArray();
    const targetName = normalizeName(validated.name);
    const duplicate = existing.some((acc) => normalizeName(acc.name) === targetName);
    if (duplicate) {
      throw new Error(`Account with name "${validated.name}" already exists`);
    }
    await db.accounts.add(validated);
  });

  return validated;
}

export async function updateAccount(
  db: CebimdekiKasaDB,
  id: string,
  patch: UpdateAccountPatch,
): Promise<Account> {
  return db.transaction('rw', db.accounts, async () => {
    const current = await db.accounts.get(id);
    if (!current) {
      throw new Error(`Account not found: ${id}`);
    }

    const updatedCandidate: Account = {
      ...current,
      ...patch,
      name: patch.name !== undefined ? patch.name.trim() : current.name,
      id: current.id,
      currency: 'TRY',
    };

    const validated = AccountSchema.parse(updatedCandidate);

    if (normalizeName(validated.name) !== normalizeName(current.name)) {
      const existing = await db.accounts.toArray();
      const targetName = normalizeName(validated.name);
      const duplicate = existing.some(
        (acc) => acc.id !== id && normalizeName(acc.name) === targetName,
      );
      if (duplicate) {
        throw new Error(`Account with name "${validated.name}" already exists`);
      }
    }

    await db.accounts.put(validated);
    return validated;
  });
}

export async function archiveAccount(db: CebimdekiKasaDB, id: string): Promise<Account> {
  return updateAccount(db, id, { archived: true });
}

export async function unarchiveAccount(db: CebimdekiKasaDB, id: string): Promise<Account> {
  return updateAccount(db, id, { archived: false });
}
