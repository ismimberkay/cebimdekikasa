import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import { getTodayISO, useAppData } from '../../app/AppDataContext';
import { addMonthsClamped, formatISODate, getYearMonth } from '../../core/dates';
import { formatTRY } from '../../core/money';
import type { Budget, Money, YearMonth } from '../../core/types';
import { db } from '../../data/db';
import { removeBudget, upsertBudget } from '../../data/repositories';
import { evaluateBudgets } from '../../domain/budget';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  MoneyInput,
  ProgressBar,
  Select,
  useToast,
} from '../../ui';

const MONTH_NAMES_TR = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

function formatYearMonthTR(ym: YearMonth): string {
  const [y, m] = ym.split('-');
  const monthIdx = Number(m) - 1;
  return `${MONTH_NAMES_TR[monthIdx] ?? m} ${y}`;
}

function shiftYearMonth(ym: YearMonth, delta: number): YearMonth {
  const [y, m] = ym.split('-').map(Number);
  const iso = formatISODate(y ?? 2026, m ?? 1, 1);
  return getYearMonth(addMonthsClamped(iso, delta));
}

export function BudgetsPage() {
  const { budgets, categories, transactions, refresh } = useAppData();
  const { showToast } = useToast();

  const [selectedYM, setSelectedYM] = useState<YearMonth>(() => getYearMonth(getTodayISO()));
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [limit, setLimit] = useState<Money | null>(null);
  const [limitError, setLimitError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.kind === 'expense'),
    [categories],
  );
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const evaluations = useMemo(
    () => evaluateBudgets(budgets, transactions, selectedYM),
    [budgets, transactions, selectedYM],
  );

  const overallEval = useMemo(
    () => evaluations.find((e) => e.categoryId === undefined),
    [evaluations],
  );
  const categoryEvals = useMemo(
    () =>
      evaluations
        .filter((e) => e.categoryId !== undefined)
        .sort((a, b) => b.ratio - a.ratio),
    [evaluations],
  );

  const openCreateModal = (defaultCatId = '') => {
    setEditingBudget(null);
    setSelectedCategoryId(defaultCatId);
    setLimit(null);
    setLimitError(undefined);
    setModalOpen(true);
  };

  const openEditModal = (budget: Budget) => {
    setEditingBudget(budget);
    setSelectedCategoryId(budget.categoryId ?? '');
    setLimit(budget.limit);
    setLimitError(undefined);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (limit === null || limit <= 0) {
      setLimitError('Lütfen 0 TL üzerinde geçerli bir limit girin.');
      return;
    }
    setLimitError(undefined);
    setSubmitting(true);
    try {
      await upsertBudget(db, {
        ...(editingBudget ? { id: editingBudget.id } : {}),
        period: 'monthly',
        ...(selectedCategoryId ? { categoryId: selectedCategoryId } : {}),
        limit,
      });
      await refresh();
      setModalOpen(false);
      showToast({
        message: editingBudget ? 'Bütçe güncellendi.' : 'Bütçe kaydedildi.',
        tone: 'success',
      });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'Bütçe kaydedilemedi.',
        tone: 'danger',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (budget: Budget) => {
    await removeBudget(db, budget.id);
    await refresh();
    showToast({
      message: 'Bütçe silindi.',
      tone: 'neutral',
      durationMs: 5000,
      action: {
        label: 'Geri Al',
        onClick: () => {
          void (async () => {
            await upsertBudget(db, {
              id: budget.id,
              period: budget.period,
              ...(budget.categoryId !== undefined ? { categoryId: budget.categoryId } : {}),
              limit: budget.limit,
            });
            await refresh();
            showToast({ message: 'Bütçe geri yüklendi.', tone: 'success' });
          })();
        },
      },
    });
  };

  const categoryOptions = [
    { value: '', label: 'Genel Aylık Bütçe (Tüm Giderler)' },
    ...expenseCategories.map((c) => ({ value: c.id, label: c.name })),
  ];

  return (
    <div className="ck-stack">
      <div className="ck-page-header">
        <div>
          <h1 className="ck-page-title">Bütçeler</h1>
          <p className="ck-page-subtitle">Aylık genel ve kategori bazlı harcama limitleri</p>
        </div>
        <div className="ck-row">
          <div className="ck-month-picker">
            <button
              type="button"
              className="ck-icon-btn"
              aria-label="Önceki ay"
              onClick={() => setSelectedYM((prev) => shiftYearMonth(prev, -1))}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <span className="ck-month-picker__label">{formatYearMonthTR(selectedYM)}</span>
            <button
              type="button"
              className="ck-icon-btn"
              aria-label="Sonraki ay"
              onClick={() => setSelectedYM((prev) => shiftYearMonth(prev, 1))}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
          <Button variant="primary" size="sm" onClick={() => openCreateModal('')}>
            <Plus size={16} aria-hidden="true" />
            <span>Bütçe Ekle</span>
          </Button>
        </div>
      </div>

      {overallEval ? (
        <Card
          title="Genel Aylık Bütçe"
          action={
            <div className="ck-row">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  const raw = budgets.find((b) => b.id === overallEval.budgetId);
                  if (raw) {
                    openEditModal(raw);
                  }
                }}
              >
                <Pencil size={14} aria-hidden="true" />
                <span>Düzenle</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  const raw = budgets.find((b) => b.id === overallEval.budgetId);
                  if (raw) {
                    void handleDelete(raw);
                  }
                }}
              >
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            </div>
          }
        >
          <div className="ck-stack">
            <ProgressBar
              label={formatYearMonthTR(selectedYM)}
              value={overallEval.spent}
              max={overallEval.limit}
              status={overallEval.status}
            />
            <div className="ck-kv-grid ck-kv-grid--3">
              <div className="ck-kv">
                <span className="ck-kv__label">Harcanan</span>
                <span className="ck-kv__value num privacy-blur">
                  {formatTRY(overallEval.spent)}
                </span>
              </div>
              <div className="ck-kv">
                <span className="ck-kv__label">Limit</span>
                <span className="ck-kv__value num privacy-blur">
                  {formatTRY(overallEval.limit)}
                </span>
              </div>
              <div className="ck-kv">
                <span className="ck-kv__label">
                  {overallEval.remaining >= 0 ? 'Kalan' : 'Aşım'}
                </span>
                <span
                  className={`ck-kv__value num privacy-blur ${overallEval.remaining < 0 ? 'ck-amount--expense' : 'ck-amount--income'}`}
                >
                  {formatTRY(Math.abs(overallEval.remaining))}
                </span>
              </div>
            </div>
          </div>
        </Card>
      ) : (
        <Card title="Genel Aylık Bütçe">
          <div className="ck-row">
            <span className="ck-muted">Henüz genel aylık bütçe belirlemediniz.</span>
            <Button variant="secondary" size="sm" onClick={() => openCreateModal('')}>
              Genel Bütçe Belirle
            </Button>
          </div>
        </Card>
      )}

      <Card title="Kategori Bütçeleri">
        {categoryEvals.length > 0 ? (
          <div className="ck-stack">
            {categoryEvals.map((ev) => {
              const cat = ev.categoryId ? categoryMap.get(ev.categoryId) : undefined;
              const rawBudget = budgets.find((b) => b.id === ev.budgetId);
              return (
                <div key={ev.budgetId} className="ck-stack" style={{ gap: 'var(--space-2)' }}>
                  <div className="ck-row" style={{ justifyContent: 'space-between' }}>
                    <div className="ck-row">
                      <Badge tone="neutral">{cat?.name ?? 'Kategori'}</Badge>
                      <span className="ck-muted num privacy-blur">
                        {formatTRY(ev.spent)} / {formatTRY(ev.limit)}
                      </span>
                    </div>
                    {rawBudget && (
                      <div className="ck-row">
                        <button
                          type="button"
                          className="ck-icon-btn"
                          aria-label="Bütçeyi düzenle"
                          onClick={() => openEditModal(rawBudget)}
                        >
                          <Pencil size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="ck-icon-btn"
                          aria-label="Bütçeyi sil"
                          onClick={() => void handleDelete(rawBudget)}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                  <ProgressBar
                    label={cat?.name ?? 'Kategori'}
                    value={ev.spent}
                    max={ev.limit}
                    status={ev.status}
                  />
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<Target size={22} />}
            title="Kategori bütçesi tanımlı değil"
            description="Market, fatura veya yemek gibi kategorilere aylık limit koyarak harcamalarınızı kontrol altında tutun."
            action={{
              label: 'Kategori Bütçesi Ekle',
              onClick: () => openCreateModal(expenseCategories[0]?.id ?? ''),
            }}
          />
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingBudget ? 'Bütçeyi Düzenle' : 'Yeni Bütçe Ekle'}
        size="sm"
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
            label="Kapsam"
            options={categoryOptions}
            value={selectedCategoryId}
            onChange={(e) => setSelectedCategoryId(e.target.value)}
            disabled={editingBudget !== null}
          />
          <MoneyInput
            label="Aylık Limit"
            value={limit}
            onChange={setLimit}
            error={limitError}
            required
          />
        </div>
      </Modal>
    </div>
  );
}
