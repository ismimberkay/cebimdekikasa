import { useMemo, useState } from 'react';
import { ArrowRight, Database, Sparkles } from 'lucide-react';
import { getTodayISO, useAppData } from '../../app/AppDataContext';
import { maskDigits } from '../../core/formatMasks';
import type { Money } from '../../core/types';
import { DEFAULT_CASH_ACCOUNT_ID, db } from '../../data/db';
import {
  importLegacyIntoDb,
  migrateLegacyToV3,
  readLegacyLocalStorage,
} from '../../data/migration';
import type { LegacyBackupData } from '../../data/migration';
import { createRecurringRule, updateAccount } from '../../data/repositories';
import { Badge, Button, Input, Modal, MoneyInput, useToast } from '../../ui';

export interface OnboardingModalProps {
  open: boolean;
}

function hasLegacyData(legacy: LegacyBackupData | null): boolean {
  if (!legacy) {
    return false;
  }
  return (
    (legacy.expenses?.length ?? 0) > 0 ||
    (legacy.cards?.length ?? 0) > 0 ||
    (legacy.balanceLogs?.length ?? 0) > 0 ||
    (legacy.assets?.length ?? 0) > 0 ||
    (legacy.recurringPlans?.length ?? 0) > 0 ||
    (legacy.recurringIncomes?.length ?? 0) > 0
  );
}

export function OnboardingModal({ open }: OnboardingModalProps) {
  const { refresh, markOnboardingDone } = useAppData();
  const { showToast } = useToast();

  const legacyData = useMemo<LegacyBackupData | null>(() => {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    try {
      return readLegacyLocalStorage(window.localStorage);
    } catch {
      return null;
    }
  }, []);

  const legacyDetected = useMemo(() => hasLegacyData(legacyData), [legacyData]);

  const [mode, setMode] = useState<'legacy' | 'fresh'>(() => (legacyDetected ? 'legacy' : 'fresh'));
  const [needsUnitChoice, setNeedsUnitChoice] = useState(false);
  const [selectedUnit, setSelectedUnit] = useState<'tl' | 'kurus'>('kurus');
  const [openingCash, setOpeningCash] = useState<Money | null>(null);
  const [salaryAmount, setSalaryAmount] = useState<Money | null>(null);
  const [salaryDay, setSalaryDay] = useState('15');
  const [salaryDayError, setSalaryDayError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const handleSkip = async () => {
    setSubmitting(true);
    try {
      await markOnboardingDone();
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportLegacy = async (unitOverride?: 'tl' | 'kurus') => {
    if (!legacyData) {
      return;
    }
    setSubmitting(true);
    try {
      const preview = migrateLegacyToV3(legacyData, unitOverride ? { unitOverride } : {});
      if (preview.needsUnitConfirmation && !unitOverride) {
        setNeedsUnitChoice(true);
        return;
      }
      const result = await importLegacyIntoDb(
        db,
        legacyData,
        unitOverride ? { unitOverride } : {},
      );
      await markOnboardingDone();
      await refresh();
      showToast({
        message: `${result.report.transactionsMigrated} işlem ve ${result.report.accountsMigrated} hesap aktarıldı.`,
        tone: 'success',
      });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Eski veriler aktarılamadı.',
        tone: 'danger',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleFreshSubmit = async () => {
    setSalaryDayError(undefined);

    if (salaryAmount !== null && salaryAmount > 0) {
      const dayNum = Number.parseInt(salaryDay, 10);
      if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) {
        setSalaryDayError('Maaş günü 1 ile 31 arasında olmalıdır.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (openingCash !== null && openingCash !== 0) {
        await updateAccount(db, DEFAULT_CASH_ACCOUNT_ID, {
          openingBalance: openingCash,
        });
      }
      if (salaryAmount !== null && salaryAmount > 0) {
        const dayNum = Number.parseInt(salaryDay, 10);
        await createRecurringRule(db, {
          kind: 'income',
          name: 'Maaş',
          amount: salaryAmount,
          dayOfMonth: dayNum,
          accountId: DEFAULT_CASH_ACCOUNT_ID,
          categoryId: 'cat_maas',
          autoPost: true,
          active: true,
          startDate: getTodayISO(),
        });
      }
      await markOnboardingDone();
      await refresh();
      showToast({
        message: 'Cebimdeki Kasa hazır. Hoş geldiniz!',
        tone: 'success',
      });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Kurulum tamamlanamadı.',
        tone: 'danger',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) {
          void handleSkip();
        }
      }}
      title="Cebimdeki Kasa'ya Hoş Geldiniz"
      size="md"
      footer={
        mode === 'legacy' && legacyDetected ? (
          <>
            <Button variant="ghost" disabled={submitting} onClick={() => setMode('fresh')}>
              Sıfırdan Başla
            </Button>
            {needsUnitChoice ? (
              <Button
                variant="primary"
                disabled={submitting}
                onClick={() => void handleImportLegacy(selectedUnit)}
              >
                Seçilen Birimle Aktar
              </Button>
            ) : (
              <Button
                variant="primary"
                disabled={submitting}
                onClick={() => void handleImportLegacy()}
              >
                <Database size={16} aria-hidden="true" />
                <span>Eski Verilerini Aktar</span>
              </Button>
            )}
          </>
        ) : (
          <>
            <Button variant="ghost" disabled={submitting} onClick={() => void handleSkip()}>
              Atla
            </Button>
            <Button variant="primary" disabled={submitting} onClick={() => void handleFreshSubmit()}>
              <span>Başla</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Button>
          </>
        )
      }
    >
      {mode === 'legacy' && legacyDetected && legacyData ? (
        <div className="ck-stack">
          <div className="ck-row">
            <Badge tone="brand">
              <Database size={12} aria-hidden="true" />
              <span>Eski Sürüm Verisi Bulundu</span>
            </Badge>
          </div>
          <p className="ck-muted">
            Tarayıcınızda önceki sürüme ait kayıtlar tespit edildi. Tek tıkla yeni veritabanına
            güvenle aktarabilirsiniz (eski kopya yedeklenir, kart CVC bilgileri temizlenir).
          </p>
          <div className="ck-kv-grid">
            <div className="ck-kv">
              <span className="ck-kv__label">Harcama / Kayıt</span>
              <span className="ck-kv__value num">{legacyData.expenses?.length ?? 0}</span>
            </div>
            <div className="ck-kv">
              <span className="ck-kv__label">Kredi Kartı</span>
              <span className="ck-kv__value num">{legacyData.cards?.length ?? 0}</span>
            </div>
            <div className="ck-kv">
              <span className="ck-kv__label">Düzenli Plan</span>
              <span className="ck-kv__value num">
                {(legacyData.recurringPlans?.length ?? 0) +
                  (legacyData.recurringIncomes?.length ?? 0)}
              </span>
            </div>
            <div className="ck-kv">
              <span className="ck-kv__label">Varlık İşlemi</span>
              <span className="ck-kv__value num">{legacyData.assets?.length ?? 0}</span>
            </div>
          </div>

          {needsUnitChoice && (
            <div className="ck-stack">
              <p className="ck-muted">
                Eski verideki tutar birimi otomatik belirlenemedi. Kayıtlarınız hangi birimdeydi?
              </p>
              <div className="ck-row">
                <Button
                  variant={selectedUnit === 'kurus' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setSelectedUnit('kurus')}
                >
                  Kuruş (v2: 15000 = 150,00 ₺)
                </Button>
                <Button
                  variant={selectedUnit === 'tl' ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => setSelectedUnit('tl')}
                >
                  TL (v1: 150 = 150,00 ₺)
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="ck-stack">
          <div className="ck-row">
            <Badge tone="brand">
              <Sparkles size={12} aria-hidden="true" />
              <span>Hızlı Kurulum</span>
            </Badge>
          </div>
          <p className="ck-muted">
            Tüm verileriniz yalnızca bu cihazda saklanır. İsterseniz başlangıç nakit bakiyenizi ve
            düzenli maaşınızı girerek hemen başlayabilirsiniz.
          </p>
          <MoneyInput
            label="Başlangıç Nakit Bakiyesi (Opsiyonel)"
            value={openingCash}
            onChange={setOpeningCash}
            hint="Cüzdanınızdaki mevcut tutar"
          />
          <div className="ck-form-grid ck-form-grid--2">
            <MoneyInput
              label="Aylık Maaş Tutarı (Opsiyonel)"
              value={salaryAmount}
              onChange={setSalaryAmount}
              hint="Düzenli gelir olarak eklenir"
            />
            <Input
              label="Maaş Günü (1–31)"
              type="text"
              inputMode="numeric"
              maxLength={2}
              value={salaryDay}
              onChange={(e) => setSalaryDay(maskDigits(e.target.value, 2))}
              error={salaryDayError}
            />
          </div>
        </div>
      )}
    </Modal>
  );
}
