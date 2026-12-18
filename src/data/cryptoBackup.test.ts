import { describe, expect, it } from 'vitest';
import type { BackupPayloadV3 } from '../core/schema';
import {
  ENCRYPTED_BACKUP_FORMAT,
  decryptBackupPayload,
  encryptBackupPayload,
  isEncryptedBackup,
} from './cryptoBackup';

const SAMPLE_PAYLOAD: BackupPayloadV3 = {
  schemaVersion: 3,
  exportedAt: '2026-01-15T10:00:00.000Z',
  accounts: [
    {
      id: 'acc-1',
      name: 'Nakit',
      type: 'cash',
      currency: 'TRY',
      openingBalance: 100000,
    },
  ],
  categories: [
    {
      id: 'cat-1',
      name: 'Market',
      kind: 'expense',
      color: '#10B981',
      icon: 'shopping-cart',
    },
  ],
  transactions: [],
  recurringRules: [],
  assetTrades: [],
  budgets: [],
  settings: {
    theme: 'light',
    privacy: false,
    schemaVersion: 3,
  },
};

describe('cryptoBackup', () => {
  it('encrypts and decrypts a BackupPayloadV3 round-trip', async () => {
    const envelope = await encryptBackupPayload(SAMPLE_PAYLOAD, 'gizli-parola-123');
    expect(isEncryptedBackup(envelope)).toBe(true);
    expect(envelope.format).toBe(ENCRYPTED_BACKUP_FORMAT);
    expect(envelope.ciphertext).not.toContain('Nakit');

    const decrypted = await decryptBackupPayload(envelope, 'gizli-parola-123');
    expect(decrypted).toEqual(SAMPLE_PAYLOAD);
  });

  it('rejects empty password on encrypt and decrypt', async () => {
    await expect(encryptBackupPayload(SAMPLE_PAYLOAD, '   ')).rejects.toThrow('parola');
    const envelope = await encryptBackupPayload(SAMPLE_PAYLOAD, 'test-pass');
    await expect(decryptBackupPayload(envelope, '')).rejects.toThrow('parola');
  });

  it('throws readable Turkish error on wrong password or tampered ciphertext', async () => {
    const envelope = await encryptBackupPayload(SAMPLE_PAYLOAD, 'dogru-parola');
    await expect(decryptBackupPayload(envelope, 'yanlis-parola')).rejects.toThrow(
      'Parola yanlış',
    );

    const tampered = { ...envelope, ciphertext: 'AAAA' + envelope.ciphertext.slice(4) };
    await expect(decryptBackupPayload(tampered, 'dogru-parola')).rejects.toThrow(
      'Parola yanlış',
    );
  });

  it('identifies encrypted envelopes via isEncryptedBackup', () => {
    expect(isEncryptedBackup(null)).toBe(false);
    expect(isEncryptedBackup(SAMPLE_PAYLOAD)).toBe(false);
    expect(
      isEncryptedBackup({
        encrypted: true,
        format: ENCRYPTED_BACKUP_FORMAT,
        salt: 'abc',
        iv: 'def',
        ciphertext: 'ghi',
      }),
    ).toBe(true);
  });
});
