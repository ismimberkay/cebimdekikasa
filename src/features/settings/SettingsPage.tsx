import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ClipboardCopy,
  Compass,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  Mail,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { ONBOARDING_META_KEY, useAppData } from '../../app/AppDataContext';
import type { RouteId } from '../../app/router';
import { formatTRY } from '../../core/money';
import type { CategoryKind, ThemeMode } from '../../core/types';
import {
  exportBackupV3,
  exportTransactionsCSV,
  exportTransactionsTSV,
  importBackup,
  parseTransactionsCSV,
} from '../../data/backup';
import type { ParsedCSVResult } from '../../data/backup';
import { copyTextToClipboard } from '../../data/clipboard';
import {
  decryptBackupPayload,
  encryptBackupPayload,
  isEncryptedBackup,
  type EncryptedBackupEnvelope,
} from '../../data/cryptoBackup';
import { db, seedDefaultData } from '../../data/db';
import { createCategory, createTransaction, removeCategory } from '../../data/repositories';
import { Badge, Button, Card, Input, Modal, Select, useToast } from '../../ui';

function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const COLOR_OPTIONS = [
  { value: '#10B981', label: 'Yeşil' },
  { value: '#3B82F6', label: 'Mavi' },
  { value: '#F59E0B', label: 'Kehribar' },
  { value: '#EF4444', label: 'Kırmızı' },
  { value: '#8B5CF6', label: 'Mor' },
  { value: '#EC4899', label: 'Pembe' },
  { value: '#06B6D4', label: 'Turkuaz' },
  { value: '#6B7280', label: 'Gri' },
];

export interface SettingsPageProps {
  onNavigate?: (route: RouteId) => void;
  onStartTour?: (startStep?: number) => void;
}

export function SettingsPage({ onNavigate, onStartTour }: SettingsPageProps) {
  const {
    accounts,
    activeAccounts,
    categories,
    transactions,
    settings,
    refresh,
    updateAppSettings,
  } = useAppData();
  const { showToast } = useToast();

  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const [pendingLegacyJson, setPendingLegacyJson] = useState<unknown | null>(null);
  const [unitModalOpen, setUnitModalOpen] = useState(false);

  const [backupPassword, setBackupPassword] = useState('');
  const [pendingEncryptedBackup, setPendingEncryptedBackup] =
    useState<EncryptedBackupEnvelope | null>(null);
  const [decryptPassword, setDecryptPassword] = useState('');
  const [decryptError, setDecryptError] = useState<string | undefined>(undefined);
  const [decrypting, setDecrypting] = useState(false);

  const [csvPreview, setCsvPreview] = useState<ParsedCSVResult | null>(null);
  const [csvAccountId, setCsvAccountId] = useState('');
  const [csvImporting, setCsvImporting] = useState(false);

  const [newCatName, setNewCatName] = useState('');
  const [newCatKind, setNewCatKind] = useState<CategoryKind>('expense');
  const [newCatColor, setNewCatColor] = useState('#3B82F6');
  const [catError, setCatError] = useState<string | undefined>(undefined);

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetting, setResetting] = useState(false);

  const handleExportJson = async () => {
    try {
      const payload = await exportBackupV3(db);
      const stamp = payload.exportedAt.slice(0, 10);
      const password = backupPassword.trim();
      if (password.length > 0) {
        const envelope = await encryptBackupPayload(payload, password);
        downloadTextFile(
          `cebimdekikasa-yedek-${stamp}.enc.json`,
          JSON.stringify(envelope, null, 2),
          'application/json;charset=utf-8',
        );
        setBackupPassword('');
        await refresh();
        showToast({ message: 'Şifreli JSON yedeği indirildi.', tone: 'success' });
      } else {
        downloadTextFile(
          `cebimdekikasa-yedek-${stamp}.json`,
          JSON.stringify(payload, null, 2),
          'application/json;charset=utf-8',
        );
        await refresh();
        showToast({ message: 'JSON yedeği indirildi.', tone: 'success' });
      }
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Yedek oluşturulamadı.',
        tone: 'danger',
      });
    }
  };

  const handleJsonFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (isEncryptedBackup(parsed)) {
        setPendingEncryptedBackup(parsed);
        setDecryptPassword('');
        setDecryptError(undefined);
        return;
      }
      const result = await importBackup(db, parsed);
      if (!result.ok) {
        if (result.needsUnitConfirmation) {
          setPendingLegacyJson(parsed);
          setUnitModalOpen(true);
          return;
        }
        showToast({
          message: result.errors[0] ?? 'Yedek dosyası geçersiz.',
          tone: 'danger',
        });
        return;
      }
      await refresh();
      showToast({
        message:
          result.sourceVersion === 'legacy'
            ? `Eski yedek aktarıldı (${result.report.transactionsMigrated} işlem).`
            : 'Yedek başarıyla geri yüklendi.',
        tone: 'success',
      });
    } catch {
      showToast({
        message: 'JSON dosyası okunamadı. Geçerli bir yedek dosyası seçin.',
        tone: 'danger',
      });
    }
  };

  const handleConfirmDecryptBackup = async () => {
    if (!pendingEncryptedBackup) {
      return;
    }
    setDecrypting(true);
    setDecryptError(undefined);
    try {
      const decrypted = await decryptBackupPayload(pendingEncryptedBackup, decryptPassword);
      const result = await importBackup(db, decrypted);
      if (!result.ok) {
        setDecryptError(result.errors[0] ?? 'Yedek dosyası geçersiz.');
        return;
      }
      setPendingEncryptedBackup(null);
      setDecryptPassword('');
      await refresh();
      showToast({ message: 'Şifreli yedek başarıyla geri yüklendi.', tone: 'success' });
    } catch (err) {
      setDecryptError(
        err instanceof Error ? err.message : 'Şifreli yedek çözülemedi.',
      );
    } finally {
      setDecrypting(false);
    }
  };

  const handleImportWithUnit = async (unit: 'kurus' | 'tl') => {
    if (pendingLegacyJson === null) {
      return;
    }
    const result = await importBackup(db, pendingLegacyJson, { unitOverride: unit });
    setUnitModalOpen(false);
    setPendingLegacyJson(null);
    if (!result.ok) {
      showToast({
        message: result.errors[0] ?? 'Yedek aktarılamadı.',
        tone: 'danger',
      });
      return;
    }
    await refresh();
    showToast({ message: 'Eski yedek başarıyla aktarıldı.', tone: 'success' });
  };

  const handleExportCsv = () => {
    const csv = exportTransactionsCSV(transactions, accounts, categories);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`cebimdekikasa-islemler-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
    showToast({ message: 'CSV dosyası indirildi.', tone: 'success' });
  };

  const handleCopySheetsTsv = async () => {
    const tsv = exportTransactionsTSV(transactions, accounts, categories);
    const ok = await copyTextToClipboard(tsv);
    if (ok) {
      showToast({
        message: "Google Sheets'e yapıştırmak için panoya kopyalandı.",
        tone: 'success',
      });
    } else {
      showToast({
        message: 'Panoya kopyalama başarısız oldu.',
        tone: 'danger',
      });
    }
  };

  const handleCsvFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    const text = await file.text();
    const parsed = parseTransactionsCSV(text);
    setCsvAccountId(activeAccounts[0]?.id ?? '');
    setCsvPreview(parsed);
  };

  const handleConfirmCsvImport = async () => {
    if (!csvPreview || !csvAccountId) {
      return;
    }
    setCsvImporting(true);
    try {
      const catByNorm = new Map(
        categories.map((c) => [c.name.trim().toLocaleLowerCase('tr-TR'), c.id]),
      );
      let importedCount = 0;
      for (const row of csvPreview.rows) {
        if (row.type === 'transfer') {
          continue;
        }
        const matchedCatId = row.category
          ? catByNorm.get(row.category.trim().toLocaleLowerCase('tr-TR'))
          : undefined;
        await createTransaction(db, {
          type: row.type,
          amount: row.amount,
          date: row.date,
          accountId: csvAccountId,
          ...(matchedCatId ? { categoryId: matchedCatId } : {}),
          ...(row.payee ? { payee: row.payee } : {}),
        });
        importedCount += 1;
      }
      await refresh();
      setCsvPreview(null);
      showToast({
        message: `${importedCount} işlem CSV dosyasından aktarıldı.`,
        tone: 'success',
      });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'CSV aktarımı başarısız oldu.',
        tone: 'danger',
      });
    } finally {
      setCsvImporting(false);
    }
  };

  const handleAddCategory = async () => {
    const trimmed = newCatName.trim();
    if (trimmed.length === 0) {
      setCatError('Kategori adı zorunludur.');
      return;
    }
    setCatError(undefined);
    try {
      await createCategory(db, {
        name: trimmed,
        kind: newCatKind,
        color: newCatColor,
        icon: 'tag',
      });
      setNewCatName('');
      await refresh();
      showToast({ message: `"${trimmed}" kategorisi eklendi.`, tone: 'success' });
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Kategori eklenemedi.');
    }
  };

  const handleRemoveCategory = async (catId: string, catName: string) => {
    await removeCategory(db, catId);
    await refresh();
    showToast({ message: `"${catName}" kategorisi silindi.`, tone: 'neutral' });
  };

  const handleResetAllData = async () => {
    if (resetConfirmText.trim().toLocaleUpperCase('tr-TR') !== 'SİL') {
      return;
    }
    setResetting(true);
    try {
      await db.transaction(
        'rw',
        [
          db.accounts,
          db.categories,
          db.transactions,
          db.recurringRules,
          db.assetTrades,
          db.budgets,
          db.settings,
          db.meta,
        ],
        async () => {
          await Promise.all([
            db.accounts.clear(),
            db.categories.clear(),
            db.transactions.clear(),
            db.recurringRules.clear(),
            db.assetTrades.clear(),
            db.budgets.clear(),
            db.settings.clear(),
            db.meta.clear(),
          ]);
        },
      );
      await seedDefaultData(db);
      await db.meta.put({
        key: ONBOARDING_META_KEY,
        value: true,
        updatedAt: new Date().toISOString(),
      });
      await refresh();
      setResetModalOpen(false);
      setResetConfirmText('');
      showToast({ message: 'Tüm veriler sıfırlandı.', tone: 'danger' });
    } finally {
      setResetting(false);
    }
  };

  const lastBackupText = settings.lastBackupAt
    ? new Intl.DateTimeFormat('tr-TR', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(settings.lastBackupAt))
    : 'Henüz yedek alınmadı';

  const importableCsvRows = csvPreview
    ? csvPreview.rows.filter((r) => r.type !== 'transfer')
    : [];
  const skippedCsvTransferCount = csvPreview
    ? csvPreview.rows.length - importableCsvRows.length
    : 0;

  return (
    <div className="ck-stack">
      <div className="ck-page-header">
        <div>
          <h1 className="ck-page-title">Ayarlar</h1>
          <p className="ck-page-subtitle">Görünüm, gizlilik, yedekleme ve kategori yönetimi</p>
        </div>
      </div>

      <Card title="Görünüm ve Gizlilik">
        <div className="ck-stack">
          <div className="ck-form-grid ck-form-grid--2">
            <Select
              label="Tema"
              options={[
                { value: 'system', label: 'Sistem Varsayılanı' },
                { value: 'light', label: 'Açık Tema' },
                { value: 'dark', label: 'Koyu Tema' },
              ]}
              value={settings.theme}
              onChange={(e) => void updateAppSettings({ theme: e.target.value as ThemeMode })}
            />
          </div>
          <label className="ck-checkbox-row">
            <input
              type="checkbox"
              checked={settings.privacy}
              onChange={(e) => void updateAppSettings({ privacy: e.target.checked })}
            />
            <span>Gizlilik modunu etkinleştir (tüm tutarları bulanıklaştır)</span>
          </label>
        </div>
      </Card>

      <Card
        title="Yedekleme ve Veri Aktarımı"
        action={
          <Badge tone={settings.lastBackupAt ? 'success' : 'warning'}>
            {settings.lastBackupAt ? 'Yedek Mevcut' : 'Yedek Alınmadı'}
          </Badge>
        }
      >
        <div className="ck-stack">
          <p className="ck-muted">Son yedekleme: {lastBackupText}</p>

          <div className="ck-form-grid ck-form-grid--2">
            <Input
              label="Yedek Parolası (İsteğe Bağlı)"
              type="password"
              autoComplete="new-password"
              placeholder="Boş bırakırsanız düz JSON indirilir"
              hint="Parola girerseniz AES-256-GCM ile şifrelenmiş .enc.json dosyası oluşturulur."
              value={backupPassword}
              onChange={(e) => setBackupPassword(e.target.value)}
            />
          </div>

          <div className="ck-row">
            <Button variant="primary" size="sm" onClick={() => void handleExportJson()}>
              {backupPassword.trim().length > 0 ? (
                <Lock size={15} aria-hidden="true" />
              ) : (
                <Download size={15} aria-hidden="true" />
              )}
              <span>
                {backupPassword.trim().length > 0
                  ? 'Şifreli Yedek İndir (.enc.json)'
                  : 'JSON Yedek İndir'}
              </span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => jsonInputRef.current?.click()}
            >
              <Upload size={15} aria-hidden="true" />
              <span>JSON Yedek Yükle</span>
            </Button>
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(e) => void handleJsonFileSelected(e)}
            />
          </div>

          <hr className="ck-divider" />

          <div className="ck-row">
            <Button variant="secondary" size="sm" onClick={handleExportCsv}>
              <FileSpreadsheet size={15} aria-hidden="true" />
              <span>CSV Dışa Aktar</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void handleCopySheetsTsv()}>
              <ClipboardCopy size={15} aria-hidden="true" />
              <span>Google Sheets&apos;e Kopyala</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => csvInputRef.current?.click()}
            >
              <Upload size={15} aria-hidden="true" />
              <span>CSV İçe Aktar</span>
            </Button>
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => void handleCsvFileSelected(e)}
            />
          </div>
        </div>
      </Card>

      <Card title="Kategori Yönetimi">
        <div className="ck-stack">
          <div className="ck-form-grid ck-form-grid--3">
            <Input
              label="Yeni Kategori Adı"
              placeholder="Örn. Eğitim"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              error={catError}
            />
            <Select
              label="Tür"
              options={[
                { value: 'expense', label: 'Gider' },
                { value: 'income', label: 'Gelir' },
              ]}
              value={newCatKind}
              onChange={(e) => setNewCatKind(e.target.value as CategoryKind)}
            />
            <Select
              label="Renk"
              options={COLOR_OPTIONS}
              value={newCatColor}
              onChange={(e) => setNewCatColor(e.target.value)}
            />
          </div>
          <div className="ck-row">
            <Button variant="primary" size="sm" onClick={() => void handleAddCategory()}>
              <Plus size={15} aria-hidden="true" />
              <span>Kategori Ekle</span>
            </Button>
          </div>

          <div className="ck-row">
            {categories.map((cat) => (
              <span key={cat.id} className="ck-category-chip">
                <span
                  className="ck-category-chip__dot"
                  style={{ backgroundColor: cat.color }}
                  aria-hidden="true"
                />
                <span>
                  {cat.name} ({cat.kind === 'income' ? 'Gelir' : 'Gider'})
                </span>
                <button
                  type="button"
                  className="ck-icon-btn"
                  style={{ width: 22, height: 22 }}
                  aria-label={`${cat.name} kategorisini sil`}
                  onClick={() => void handleRemoveCategory(cat.id, cat.name)}
                >
                  <Trash2 size={12} aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        </div>
      </Card>

      <Card title="Geri Bildirim ve Destek">
        <div className="ck-stack">
          <p className="ck-muted">
            Cebimdeki Kasa tamamen cihazınızda çalışır ve sunucuya veri göndermez. Hata bildirimi
            veya önerileriniz için doğrudan e-posta gönderebilir, rehbere göz atabilir ya da GitHub
            Issues açabilirsiniz.
          </p>
          <div className="ck-row">
            {onStartTour && (
              <Button variant="primary" size="sm" onClick={() => onStartTour(0)}>
                <Compass size={15} aria-hidden="true" />
                <span>Uygulama Turunu Başlat</span>
              </Button>
            )}
            {onNavigate && (
              <Button variant="secondary" size="sm" onClick={() => onNavigate('guide')}>
                <BookOpen size={15} aria-hidden="true" />
                <span>Rehber &amp; SSS</span>
              </Button>
            )}
            <a
              href="mailto:berkaymanci@gmail.com?subject=Cebimdeki%20Kasa%20Geri%20Bildirim"
              className="ck-btn ck-btn--secondary ck-btn--sm"
            >
              <Mail size={15} aria-hidden="true" />
              <span>berkaymanci@gmail.com</span>
            </a>
            <a
              href="https://github.com/ismimberkay/cebimdekikasa/issues"
              target="_blank"
              rel="noreferrer"
              className="ck-btn ck-btn--secondary ck-btn--sm"
            >
              <ExternalLink size={15} aria-hidden="true" />
              <span>GitHub Issues</span>
            </a>
          </div>
        </div>
      </Card>

      <Card title="Tehlikeli Bölge" className="ck-danger-zone">
        <div className="ck-stack">
          <p className="ck-muted">
            Tüm hesaplar, işlemler, bütçeler, planlar ve birikim kayıtları kalıcı olarak
            silinecektir. Devam etmeden önce yedek almanız önerilir.
          </p>
          <div className="ck-row">
            <Button variant="secondary" size="sm" onClick={() => void handleExportJson()}>
              <Download size={15} aria-hidden="true" />
              <span>Önce Yedek İndir</span>
            </Button>
            <Button variant="danger" size="sm" onClick={() => setResetModalOpen(true)}>
              <AlertTriangle size={15} aria-hidden="true" />
              <span>Tüm Verileri Sıfırla</span>
            </Button>
          </div>
        </div>
      </Card>

      <Modal
        open={pendingEncryptedBackup !== null}
        onClose={() => {
          if (!decrypting) {
            setPendingEncryptedBackup(null);
            setDecryptPassword('');
            setDecryptError(undefined);
          }
        }}
        title="Şifreli Yedek Parolası"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={decrypting}
              onClick={() => {
                setPendingEncryptedBackup(null);
                setDecryptPassword('');
                setDecryptError(undefined);
              }}
            >
              Vazgeç
            </Button>
            <Button
              variant="primary"
              disabled={decrypting || decryptPassword.trim().length === 0}
              onClick={() => void handleConfirmDecryptBackup()}
            >
              {decrypting ? 'Çözülüyor...' : 'Çöz ve Geri Yükle'}
            </Button>
          </>
        }
      >
        <div className="ck-stack">
          <p className="ck-muted">
            Bu yedek dosyası AES-256-GCM ile şifrelenmiş. Geri yüklemek için yedeği oluştururken
            belirlediğiniz parolayı girin.
          </p>
          <Input
            label="Yedek Parolası"
            type="password"
            autoComplete="current-password"
            placeholder="Parolanızı girin"
            value={decryptPassword}
            onChange={(e) => {
              setDecryptPassword(e.target.value);
              if (decryptError) {
                setDecryptError(undefined);
              }
            }}
            error={decryptError}
          />
        </div>
      </Modal>

      <Modal
        open={unitModalOpen}
        onClose={() => {
          setUnitModalOpen(false);
          setPendingLegacyJson(null);
        }}
        title="Eski Yedek Birim Seçimi"
        size="sm"
      >
        <div className="ck-stack">
          <p className="ck-muted">
            Yüklediğiniz eski yedek dosyasındaki tutar birimi otomatik belirlenemedi. Lütfen
            verilerin hangi birimde kaydedildiğini seçin:
          </p>
          <div className="ck-row">
            <Button variant="primary" size="sm" onClick={() => void handleImportWithUnit('kurus')}>
              Kuruş (v2: 15000 = 150,00 ₺)
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void handleImportWithUnit('tl')}>
              TL (v1: 150 = 150,00 ₺)
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={csvPreview !== null}
        onClose={() => setCsvPreview(null)}
        title="CSV İçe Aktarım Önizlemesi"
        size="md"
        footer={
          <>
            <Button variant="secondary" disabled={csvImporting} onClick={() => setCsvPreview(null)}>
              Vazgeç
            </Button>
            <Button
              variant="primary"
              disabled={csvImporting || !csvPreview || importableCsvRows.length === 0 || !csvAccountId}
              onClick={() => void handleConfirmCsvImport()}
            >
              {csvPreview ? `${importableCsvRows.length} Satırı Aktar` : 'Aktar'}
            </Button>
          </>
        }
      >
        {csvPreview && (
          <div className="ck-stack">
            <div className="ck-kv-grid">
              <div className="ck-kv">
                <span className="ck-kv__label">Aktarılacak Satır</span>
                <span className="ck-kv__value num">{importableCsvRows.length}</span>
              </div>
              <div className="ck-kv">
                <span className="ck-kv__label">Atlanan Satır</span>
                <span className="ck-kv__value num">
                  {csvPreview.skippedRows.length + skippedCsvTransferCount}
                </span>
              </div>
            </div>
            {skippedCsvTransferCount > 0 && (
              <p className="ck-muted">
                {skippedCsvTransferCount} transfer satırı CSV aktarımında otomatik atlanacaktır.
              </p>
            )}

            <Select
              label="Hedef Hesap"
              options={activeAccounts.map((a) => ({ value: a.id, label: a.name }))}
              value={csvAccountId}
              onChange={(e) => setCsvAccountId(e.target.value)}
              placeholder="Hesap seçin"
              required
            />

            {importableCsvRows.length > 0 && (
              <div className="ck-table-wrap">
                <table className="ck-table">
                  <thead>
                    <tr>
                      <th>Tarih</th>
                      <th>Tür</th>
                      <th>Açıklama</th>
                      <th className="ck-table__num">Tutar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importableCsvRows.slice(0, 5).map((r) => (
                      <tr key={r.line}>
                        <td className="num">{r.date}</td>
                        <td>{r.type}</td>
                        <td>{r.payee || '-'}</td>
                        <td className="ck-table__num num">{formatTRY(r.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={resetModalOpen}
        onClose={() => {
          setResetModalOpen(false);
          setResetConfirmText('');
        }}
        title="Tüm Verileri Sıfırla"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              disabled={resetting}
              onClick={() => {
                setResetModalOpen(false);
                setResetConfirmText('');
              }}
            >
              Vazgeç
            </Button>
            <Button
              variant="danger"
              disabled={
                resetting || resetConfirmText.trim().toLocaleUpperCase('tr-TR') !== 'SİL'
              }
              onClick={() => void handleResetAllData()}
            >
              Kalıcı Olarak Sıfırla
            </Button>
          </>
        }
      >
        <div className="ck-stack">
          <p className="ck-muted">
            Bu işlem geri alınamaz. Devam etmek için aşağıdaki kutuya <strong>SİL</strong> yazın.
          </p>
          <Input
            label='Onay için "SİL" yazın'
            placeholder="SİL"
            value={resetConfirmText}
            onChange={(e) => setResetConfirmText(e.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
}
