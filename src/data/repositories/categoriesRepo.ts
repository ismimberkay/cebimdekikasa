import { createId } from '../../core/ids';
import { CategorySchema } from '../../core/schema';
import type { Category, CategoryKind } from '../../core/types';
import type { CebimdekiKasaDB } from '../db';

export interface CreateCategoryInput {
  id?: string;
  name: string;
  icon: string;
  color: string;
  kind: CategoryKind;
}

export interface UpdateCategoryPatch {
  name?: string;
  icon?: string;
  color?: string;
  kind?: CategoryKind;
}

function normalizeName(name: string): string {
  return name.trim().toLocaleLowerCase('tr-TR');
}

export async function listCategories(
  db: CebimdekiKasaDB,
  kind?: CategoryKind,
): Promise<Category[]> {
  if (kind !== undefined) {
    return db.categories.where('kind').equals(kind).toArray();
  }
  return db.categories.toArray();
}

export async function createCategory(
  db: CebimdekiKasaDB,
  input: CreateCategoryInput,
): Promise<Category> {
  const candidate: Category = {
    id: input.id ?? createId(),
    name: input.name.trim(),
    icon: input.icon.trim(),
    color: input.color.trim(),
    kind: input.kind,
  };

  const validated = CategorySchema.parse(candidate);

  await db.transaction('rw', db.categories, async () => {
    const existing = await db.categories.where('kind').equals(validated.kind).toArray();
    const targetName = normalizeName(validated.name);
    if (existing.some((c) => normalizeName(c.name) === targetName)) {
      throw new Error(`Category "${validated.name}" already exists for kind "${validated.kind}"`);
    }
    await db.categories.add(validated);
  });

  return validated;
}

export async function updateCategory(
  db: CebimdekiKasaDB,
  id: string,
  patch: UpdateCategoryPatch,
): Promise<Category> {
  return db.transaction('rw', db.categories, async () => {
    const current = await db.categories.get(id);
    if (!current) {
      throw new Error(`Category not found: ${id}`);
    }

    const candidate: Category = {
      ...current,
      ...patch,
      id: current.id,
      name: patch.name !== undefined ? patch.name.trim() : current.name,
      icon: patch.icon !== undefined ? patch.icon.trim() : current.icon,
      color: patch.color !== undefined ? patch.color.trim() : current.color,
    };

    const validated = CategorySchema.parse(candidate);
    const sameKind = await db.categories.where('kind').equals(validated.kind).toArray();
    const targetName = normalizeName(validated.name);
    if (sameKind.some((c) => c.id !== id && normalizeName(c.name) === targetName)) {
      throw new Error(`Category "${validated.name}" already exists for kind "${validated.kind}"`);
    }

    await db.categories.put(validated);
    return validated;
  });
}

export async function removeCategory(db: CebimdekiKasaDB, id: string): Promise<void> {
  await db.categories.delete(id);
}
