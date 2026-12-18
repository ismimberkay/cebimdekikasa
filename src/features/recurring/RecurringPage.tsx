import { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { getTodayISO, useAppData } from '../../app/AppDataContext';
import { getYearMonth, isValidISODate } from '../../core/dates';
import { maskDigits, maskMoneyTyping, maskPercentTyping } from '../../core/formatMasks';
import { calculateCashback, formatTRY, parseTRAmount, toKurus } from '../../core/money';
import type { CashbackConfig, CategoryKind, Money, RecurringRule } from '../../core/types';
import { db } from '../../data/db';
import {
  createRecurringRule,
  createTransaction,
  removeRecurringRule,
  toggleRecurringActive,
  updateRecurringRule,
} from '../../data/repositories';
import {
  Badge,
  Button,
  Card,
  DateInput,
  EmptyState,
  Input,
  Modal,
  MoneyInput,
  Select,
  Tabs,
  useToast,
} from '../../ui';

interface RuleFormErrors {
  name?: string;
  amount?: string;
  dayOfMonth?: string;
  accountId?: string;
  startDate?: string;
  cashbackValue?: string;
  cashbackUntil?: string;
}

export function RecurringPage() {
  const { activeAccounts, accounts, categories, recurringRules, refresh } = useAppData();
  const { showToast } = useToast();

  const [kindTab, setKindTab] = useState<CategoryKind>('expense');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<RecurringRule | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RecurringRule | null>(null);

  const [kind, setKind] = useState<CategoryKind>('expense');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState<Money | null>(null);
  const [dayOfMonth, setDayOfMonth] = useState('1');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [startDate, setStartDate] = useState(() => getTodayISO());
  const [autoPost, setAutoPost] = useState(false);
  const [cashbackMode, setCashbackMode] = useState<'none' | 'percent' | 'fixed'>('none');
  const [cashbackValueText, setCashbackValueText] = useState('');
  const [cashbackUntil, setCashbackUntil] = useState('');
  const [errors, setErrors] = useState<RuleFormErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const today = useMemo(() => getTodayISO(), []);
  const currentYM = useMemo(() => getYearMonth(today), [today]);

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filteredRules = useMemo(
    () =>
      recurringRules
        .filter((r) => r.kind === kindTab)
        .sort((a, b) => Number(b.active) - Number(a.active) || a.dayOfMonth - b.dayOfMonth),
    [recurringRules, kindTab],
  );

  const openCreateModal = () => {
    const defaultCat = categories.find((c) => c.kind === kindTab)?.id ?? '';
    setEditingRule(null);
    setKind(kindTab);
    setName('');
    setAmount(null);
    setDayOfMonth('1');
    setAccountId(activeAccounts[0]?.id ?? '');
    setCategoryId(defaultCat);
    setStartDate(today);
    setAutoPost(false);
    setCashbackMode('none');
    setCashbackValueText('');
    setCashbackUntil('');
    setErrors({});
    setModalOpen(true);
  };

  const openEditModal = (rule: RecurringRule) => {
    setEditingRule(rule);
    setKind(rule.kind);
    setName(rule.name);
    setAmount(rule.amount);
    setDayOfMonth(String(rule.dayOfMonth));
    setAccountId(rule.accountId);
    setCategoryId(rule.categoryId ?? '');
    setStartDate(rule.startDate);
    setAutoPost(rule.autoPost);
    if (rule.cashback) {
      setCashbackMode(rule.cashback.type);
      setCashbackValueText(
        rule.cashback.type === 'percent'
          ? String(rule.cashback.value)
          : String(rule.cashback.value / 100),
      );
      setCashbackUntil(rule.cashback.until ?? '');
    } else {
      setCashbackMode('none');
      setCashbackValueText('');
      setCashbackUntil('');
    }
    setErrors({});
    setModalOpen(true);
  };

  const handleSave = async () => {
    const errs: RuleFormErrors = {};
    const trimmedName = name.trim();
    if (trimmedName.length === 0) {
      errs.name = 'Plan adı zorunludur.';
    }
    if (amount === null || amount <= 0) {
      errs.amount = 'Geçerli bir tutar girin.';
    }
    const dayNum = Number.parseInt(dayOfMonth, 10);
    if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) {
      errs.dayOfMonth = 'Gün 1 ile 31 arasında olmalıdır.';
    }
    if (!accountId) {
      errs.accountId = 'Hesap seçin.';
    }
    if (!isValidISODate(startDate)) {
      errs.startDate = 'Geçerli bir başlangıç tarihi girin.';
    }

    let cashback: CashbackConfig | undefined;
    if (kind === 'expense' && cashbackMode !== 'none') {
      const parsedVal = parseTRAmount(cashbackValueText);
      if (!Number.isFinite(parsedVal) || parsedVal <= 0) {
        errs.cashbackValue = 'Geçerli bir iade değeri girin.';
      } else if (cashbackMode === 'percent' && parsedVal > 100) {
        errs.cashbackValue = 'Yüzde değeri 100’den büyük olamaz.';
      }
      if (cashbackUntil.trim().length > 0 && !isValidISODate(cashbackUntil.trim())) {
        errs.cashbackUntil = 'Geçerli bir bitiş tarihi girin.';
      }
      if (!errs.cashbackValue && !errs.cashbackUntil) {
        cashback = {
          type: cashbackMode,
          value: cashbackMode === 'percent' ? parsedVal : toKurus(parsedVal),
          ...(cashbackUntil.trim().length > 0 ? { until: cashbackUntil.trim() } : {}),
        };
      }
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setSubmitting(true);
    try {
      if (editingRule) {
        await updateRecurringRule(db, editingRule.id, {
          kind,
          name: trimmedName,
          amount: amount as Money,
          dayOfMonth: dayNum,
          accountId,
          categoryId: categoryId || undefined,
          autoPost,
          cashback,
          startDate,
        });
        showToast({ message: 'Plan güncellendi.', tone: 'success' });
      } else {
        await createRecurringRule(db, {
          kind,
          name: trimmedName,
          amount: amount as Money,
          dayOfMonth: dayNum,
          accountId,
          ...(categoryId ? { categoryId } : {}),
          autoPost,
          active: true,
          ...(cashback ? { cashback } : {}),
          startDate,
        });
        showToast({ message: 'Yeni düzenli plan oluşturuldu.', tone: 'success' });
      }
      await refresh();
      setModalOpen(false);
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Plan kaydedilemedi.',
        tone: 'danger',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (rule: RecurringRule) => {
    await toggleRecurringActive(db, rule.id);
    await refresh();
    showToast({
      message: rule.active
        ? `${rule.name} duraklatıldı (geçmiş kayıtlar korundu).`
        : `${rule.name} yeniden aktifleştirildi.`,
      tone: 'neutral',
    });
  };

  const handleMarkPaid = async (rule: RecurringRule) => {
    const cb = rule.kind === 'expense' ? calculateCashback(rule.amount, rule.cashback, today) : 0;
    const netAmount = Math.max(0, rule.amount - cb);
    await createTransaction(db, {
      type: rule.kind,
      amount: netAmount,
      date: today,
      accountId: rule.accountId,
      ...(rule.categoryId ? { categoryId: rule.categoryId } : {}),
      payee: rule.name,
      recurringId: rule.id,
    });
    await updateRecurringRule(db, rule.id, { lastPostedPeriod: currentYM });
    await refresh();
    showToast({
      message: `${rule.name} (${formatTRY(netAmount)}) bugün için işlendi.`,
      tone: 'success',
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    await removeRecurringRule(db, deleteTarget.id);
    setDeleteTarget(null);
    await refresh();
    showToast({ message: 'Düzenli plan silindi.', tone: 'danger' });
  };

  const tabItems = [
    {
      id: 'expense',
      label: 'Düzenli Giderler',
      badge: recurringRules.filter((r) => r.kind === 'expense').length,
    },
    {
      id: 'income',
      label: 'Düzenli Gelirler',
      badge: recurringRules.filter((r) => r.kind === 'income').length,
    },
  ];

  const matchingCategories = categories.filter((c) => c.kind === kind);

  return (
    <div className="ck-stack">
      <div className="ck-page-header">
        <div>
          <h1 className="ck-page-title">Düzenli Ödemeler ve Gelirler</h1>
          <p className="ck-page-subtitle">Abonelikler, faturalar, kira ve düzenli maaş planları</p>
        </div>
        <div className="ck-row">
          <Tabs
            items={tabItems}
            activeId={kindTab}
            onChange={(id) => setKindTab(id as CategoryKind)}
          />
          <Button variant="primary" size="sm" onClick={openCreateModal}>
            <Plus size={16} aria-hidden="true" />
            <span>Yeni Plan</span>
          </Button>
        </div>
      </div>

      <Card title={kindTab === 'expense' ? 'Düzenli Gider Planları' : 'Düzenli Gelir Planları'}>
        {filteredRules.length > 0 ? (
          <div className="ck-list">
            {filteredRules.map((rule) => {
              const acc = accountMap.get(rule.accountId);
              const cat = rule.categoryId ? categoryMap.get(rule.categoryId) : undefined;
              const cb =
                rule.kind === 'expense' ? calculateCashback(rule.amount, rule.cashback, today) : 0;
              const netAmount = rule.amount - cb;
              const alreadyPostedThisMonth = rule.lastPostedPeriod === currentYM;

              return (
                <div key={rule.id} className="ck-list-item">
                  <div className="ck-list-item__main">
                    <div className="ck-row" style={{ gap: 'var(--space-2)' }}>
                      <span className="ck-list-item__title">{rule.name}</span>
                      <Badge tone={rule.active ? 'success' : 'neutral'}>
                        {rule.active ? 'Aktif' : 'Duraklatıldı'}
                      </Badge>
                      <Badge tone={rule.autoPost ? 'brand' : 'warning'}>
                        {rule.autoPost ? 'Otomatik' : 'Manuel'}
                      </Badge>
                      {cb > 0 && (
                        <Badge tone="success">
                          İade: {formatTRY(cb)}
                          {rule.cashback?.until ? ` (${rule.cashback.until})` : ''}
                        </Badge>
                      )}
                    </div>
                    <div className="ck-list-item__meta">
                      <span className="num">Her ayın {rule.dayOfMonth}. günü</span>
                      <span>·</span>
                      <span>{acc?.name ?? ''}</span>
                      {cat && (
                        <>
                          <span>·</span>
                          <span>{cat.name}</span>
                        </>
                      )}
                      {alreadyPostedThisMonth && (
                        <>
                          <span>·</span>
                          <span>Bu ay işlendi</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="ck-list-item__right">
                    <span
                      className={`ck-amount ck-amount--${rule.kind} num privacy-blur`}
                    >
                      {formatTRY(netAmount)}
                    </span>

                    {rule.active && !rule.autoPost && !alreadyPostedThisMonth && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void handleMarkPaid(rule)}
                      >
                        <CheckCircle2 size={14} aria-hidden="true" />
                        <span>
                          {rule.kind === 'expense' ? 'Ödendi Olarak İşaretle' : 'Alındı İşaretle'}
                        </span>
                      </Button>
                    )}

                    <button
                      type="button"
                      className="ck-icon-btn"
                      aria-label={rule.active ? 'Planı duraklat' : 'Planı devam ettir'}
                      onClick={() => void handleToggleActive(rule)}
                    >
                      {rule.active ? (
                        <Pause size={16} aria-hidden="true" />
                      ) : (
                        <Play size={16} aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      className="ck-icon-btn"
                      aria-label="Planı düzenle"
                      onClick={() => openEditModal(rule)}
                    >
                      <Pencil size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="ck-icon-btn"
                      aria-label="Planı sil"
                      onClick={() => setDeleteTarget(rule)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<CalendarClock size={22} />}
            title={
              kindTab === 'expense' ? 'Henüz düzenli gider yok' : 'Henüz düzenli gelir yok'
            }
            description="Her ay tekrarlayan abonelik, fatura veya maaşlarınızı planlayarak takibi kolaylaştırın."
            action={{ label: 'Yeni Plan Ekle', onClick: openCreateModal }}
          />
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRule ? 'Planı Düzenle' : 'Yeni Düzenli Plan'}
        size="md"
        footer={
          <>
            <Button variant="secondary" disabled={submitting} onClick={() => setModalOpen(false)}>
              Vazgeç
            </Button>
            <Button variant="primary" disabled={submitting} onClick={() => void handleSave()}>
              Kaydet
            </Button>
          </>
        }
      >
        <div className="ck-stack">
          <Select
            label="Tür"
            options={[
              { value: 'expense', label: 'Düzenli Gider' },
              { value: 'income', label: 'Düzenli Gelir' },
            ]}
            value={kind}
            onChange={(e) => {
              const nextKind = e.target.value as CategoryKind;
              setKind(nextKind);
              const firstCat = categories.find((c) => c.kind === nextKind)?.id ?? '';
              setCategoryId(firstCat);
            }}
          />

          <Input
            label="Plan Adı"
            placeholder={kind === 'expense' ? 'Örn. Spotify / Kira' : 'Örn. Maaş'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={errors.name}
            required
          />

          <div className="ck-form-grid ck-form-grid--2">
            <MoneyInput
              label="Tutar"
              value={amount}
              onChange={setAmount}
              error={errors.amount}
              required
            />
            <Input
              label="Ayın Günü (1–31)"
              type="text"
              inputMode="numeric"
              maxLength={2}
              value={dayOfMonth}
              onChange={(e) => setDayOfMonth(maskDigits(e.target.value, 2))}
              error={errors.dayOfMonth}
              required
            />
          </div>

          <div className="ck-form-grid ck-form-grid--2">
            <Select
              label="Hesap"
              options={activeAccounts.map((a) => ({ value: a.id, label: a.name }))}
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              error={errors.accountId}
              placeholder="Hesap seçin"
              required
            />
            <Select
              label="Kategori"
              options={matchingCategories.map((c) => ({ value: c.id, label: c.name }))}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              placeholder="Kategori seçin"
            />
          </div>

          <DateInput
            label="Başlangıç Tarihi"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            error={errors.startDate}
            required
          />

          <label className="ck-checkbox-row">
            <input
              type="checkbox"
              checked={autoPost}
              onChange={(e) => setAutoPost(e.target.checked)}
            />
            <span>Günü gelince otomatik olarak işlemlere ekle</span>
          </label>

          {kind === 'expense' && (
            <>
              <hr className="ck-divider" />
              <div className="ck-form-grid ck-form-grid--3">
                <Select
                  label="Cashback / İade"
                  options={[
                    { value: 'none', label: 'Yok' },
                    { value: 'percent', label: 'Yüzde (%)' },
                    { value: 'fixed', label: 'Sabit Tutar (TL)' },
                  ]}
                  value={cashbackMode}
                  onChange={(e) => {
                    const nextMode = e.target.value as 'none' | 'percent' | 'fixed';
                    setCashbackMode(nextMode);
                    if (nextMode === 'percent') {
                      setCashbackValueText((prev) => maskPercentTyping(prev));
                    } else if (nextMode === 'fixed') {
                      setCashbackValueText((prev) => maskMoneyTyping(prev));
                    }
                  }}
                />
                {cashbackMode !== 'none' && (
                  <>
                    <Input
                      label={cashbackMode === 'percent' ? 'İade Yüzdesi (%)' : 'İade Tutarı (TL)'}
                      type="text"
                      inputMode="decimal"
                      placeholder={cashbackMode === 'percent' ? 'Örn. 50' : 'Örn. 100'}
                      value={cashbackValueText}
                      onChange={(e) =>
                        setCashbackValueText(
                          cashbackMode === 'percent'
                            ? maskPercentTyping(e.target.value)
                            : maskMoneyTyping(e.target.value),
                        )
                      }
                      error={errors.cashbackValue}
                    />
                    <DateInput
                      label="Kampanya Bitiş Tarihi"
                      value={cashbackUntil}
                      onChange={(e) => setCashbackUntil(e.target.value)}
                      error={errors.cashbackUntil}
                      hint="Gelecek tarih seçilebilir"
                    />
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Planı Sil"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Vazgeç
            </Button>
            <Button variant="danger" onClick={() => void handleConfirmDelete()}>
              Sil
            </Button>
          </>
        }
      >
        <p className="ck-muted">
          <strong>{deleteTarget?.name}</strong> planı silinecek. Geçmişte işlenmiş harcama/gelir
          kayıtları korunacaktır.
        </p>
      </Modal>
    </div>
  );
}
