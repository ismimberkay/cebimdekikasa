import { validateBackupV3, type BackupPayloadV3 } from '../core/schema';

export const ENCRYPTED_BACKUP_FORMAT = 'cebimdekikasa-aes-gcm-v1' as const;
const PBKDF2_ITERATIONS = 100000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

export interface EncryptedBackupEnvelope {
  encrypted: true;
  format: typeof ENCRYPTED_BACKUP_FORMAT;
  salt: string;
  iv: string;
  ciphertext: string;
}

function getCryptoSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Bu tarayıcı WebCrypto şifreleme desteğini sağlamıyor.');
  }
  return subtle;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
): Promise<CryptoKey> {
  const subtle = getCryptoSubtle();
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export function isEncryptedBackup(raw: unknown): raw is EncryptedBackupEnvelope {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return false;
  }
  const rec = raw as Record<string, unknown>;
  return (
    rec['encrypted'] === true &&
    rec['format'] === ENCRYPTED_BACKUP_FORMAT &&
    typeof rec['salt'] === 'string' &&
    rec['salt'].length > 0 &&
    typeof rec['iv'] === 'string' &&
    rec['iv'].length > 0 &&
    typeof rec['ciphertext'] === 'string' &&
    rec['ciphertext'].length > 0
  );
}

export async function encryptBackupPayload(
  payload: BackupPayloadV3,
  password: string,
): Promise<EncryptedBackupEnvelope> {
  if (password.trim().length === 0) {
    throw new Error('Şifreli yedek için parola boş bırakılamaz.');
  }
  const subtle = getCryptoSubtle();
  const salt = new Uint8Array(new ArrayBuffer(SALT_BYTES));
  const iv = new Uint8Array(new ArrayBuffer(IV_BYTES));
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesKey(password, salt);
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuffer = await subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  return {
    encrypted: true,
    format: ENCRYPTED_BACKUP_FORMAT,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
  };
}

export async function decryptBackupPayload(
  envelope: EncryptedBackupEnvelope,
  password: string,
): Promise<BackupPayloadV3> {
  if (password.trim().length === 0) {
    throw new Error('Şifreli yedeği açmak için parola girin.');
  }
  const subtle = getCryptoSubtle();

  let salt: Uint8Array<ArrayBuffer>;
  let iv: Uint8Array<ArrayBuffer>;
  let ciphertext: Uint8Array<ArrayBuffer>;
  try {
    salt = base64ToBytes(envelope.salt);
    iv = base64ToBytes(envelope.iv);
    ciphertext = base64ToBytes(envelope.ciphertext);
  } catch {
    throw new Error('Şifreli yedek dosyası bozuk veya eksik.');
  }

  if (salt.length !== SALT_BYTES || iv.length !== IV_BYTES || ciphertext.length === 0) {
    throw new Error('Şifreli yedek dosyası geçersiz formatta.');
  }

  const key = await deriveAesKey(password, salt);
  let plainBuffer: ArrayBuffer;
  try {
    plainBuffer = await subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  } catch {
    throw new Error('Parola yanlış veya şifreli yedek dosyası bozulmuş.');
  }

  let parsed: unknown;
  try {
    const jsonText = new TextDecoder().decode(plainBuffer);
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Çözülen yedek verisi okunamadı.');
  }

  const validated = validateBackupV3(parsed);
  if (!validated.ok) {
    throw new Error('Çözülen yedek dosyası geçerli v3 şemasına uymuyor.');
  }
  return validated.data;
}
