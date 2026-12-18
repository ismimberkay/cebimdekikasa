import { SettingsSchema } from '../../core/schema';
import type { Settings } from '../../core/types';
import { DEFAULT_SETTINGS, SETTINGS_SINGLETON_KEY, type CebimdekiKasaDB } from '../db';

export type UpdateSettingsPatch = Partial<Omit<Settings, 'schemaVersion'>>;

export async function getSettings(db: CebimdekiKasaDB): Promise<Settings> {
  const row = await db.settings.get(SETTINGS_SINGLETON_KEY);
  if (!row) {
    return { ...DEFAULT_SETTINGS };
  }
  const settings: Settings = {
    theme: row.theme,
    privacy: row.privacy,
    schemaVersion: row.schemaVersion,
    ...(row.lastBackupAt !== undefined ? { lastBackupAt: row.lastBackupAt } : {}),
  };
  return settings;
}

export async function updateSettings(
  db: CebimdekiKasaDB,
  patch: UpdateSettingsPatch,
): Promise<Settings> {
  return db.transaction('rw', db.settings, async () => {
    const current = await getSettings(db);
    const merged: Settings = {
      ...current,
      ...patch,
      schemaVersion: 3,
    };
    if ('lastBackupAt' in patch && patch.lastBackupAt === undefined) {
      delete merged.lastBackupAt;
    }
    const validated = SettingsSchema.parse(merged);
    await db.settings.put({
      key: SETTINGS_SINGLETON_KEY,
      ...validated,
    });
    return validated;
  });
}
