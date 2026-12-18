import { useMemo, useState } from 'react';
import { BarChart3, ChevronLeft, ChevronRight, PieChart } from 'lucide-react';
import { getTodayISO, useAppData } from '../../app/AppDataContext';
import {
  addMonthsClamped,
  compareISODate,
  daysInMonth,
  formatISODate,
  getYearMonth,
  parseISODate,
} from '../../core/dates';
import { formatTRY } from '../../core/money';
import type { Money, YearMonth } from '../../core/types';
import { calculatePeriodCashflow } from '../../domain/ledger';
import { BarChart, Card, DonutChart, EmptyState, Tabs } from '../../ui';
import type { BarChartDatum, DonutSlice } from '../../ui';

const MONTH_SHORT_TR = [
  'Oca',
  'Şub',
  'Mar',
  'Nis',
  'May',
  'Haz',
  'Tem',
  'Ağu',
  'Eyl',
  'Eki',
  'Kas',
  'Ara',
];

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

export function AnalysisPage() {
  const { categories, transactions } = useAppData();

  const [rangeMonths, setRangeMonths] = useState<'6' | '12'>('6');
  const [selectedYM, setSelectedYM] = useState<YearMonth>(() => getYearMonth(getTodayISO()));

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const prevYM = useMemo(() => shiftYearMonth(selectedYM, -1), [selectedYM]);

  const trendData = useMemo<BarChartDatum[]>(() => {
    const count = rangeMonths === '12' ? 12 : 6;
    const [y, m] = selectedYM.split('-').map(Number);
    const anchor = formatISODate(y ?? 2026, m ?? 1, 1);
    const items: BarChartDatum[] = [];

    for (let i = count - 1; i >= 0; i -= 1) {
      const refIso = addMonthsClamped(anchor, -i);
      const parsed = parseISODate(refIso);
      const start = formatISODate(parsed.year, parsed.month, 1);
      const end = formatISODate(parsed.year, parsed.month, daysInMonth(parsed.year, parsed.month));
      const flow = calculatePeriodCashflow(transactions, start, end);
      items.push({
        label: `${MONTH_SHORT_TR[parsed.month - 1] ?? parsed.month}`,
        income: flow.income,
        expense: flow.expense,
      });
    }
    return items;
  }, [rangeMonths, selectedYM, transactions]);

  const hasTrendData = useMemo(
    () => trendData.some((d) => d.income > 0 || d.expense > 0),
    [trendData],
  );

  const monthCategoryTotals = useMemo(() => {
    const collectForMonth = (ym: YearMonth): Map<string, Money> => {
      const [y, m] = ym.split('-').map(Number);
      const start = formatISODate(y ?? 2026, m ?? 1, 1);
      const end = formatISODate(y ?? 2026, m ?? 1, daysInMonth(y ?? 2026, m ?? 1));
      const totals = new Map<string, Money>();

      for (const tx of transactions) {
        if (tx.type !== 'expense' || tx.assetTradeId !== undefined) {
          continue;
        }
        if (compareISODate(tx.date, start) < 0 || compareISODate(tx.date, end) > 0) {
          continue;
        }
        const key = tx.categoryId ?? 'uncategorized';
        totals.set(key, (totals.get(key) ?? 0) + tx.amount);
      }
      return totals;
    };

    const current = collectForMonth(selectedYM);
    const previous = collectForMonth(prevYM);
    return { current, previous };
  }, [transactions, selectedYM, prevYM]);

  const donutSlices = useMemo<DonutSlice[]>(() => {
    return Array.from(monthCategoryTotals.current.entries())
      .map(([catId, value]) => {
        const cat = categoryMap.get(catId);
        return {
          id: catId,
          label: cat?.name ?? 'Diğer',
          value,
          color: cat?.color ?? '#6B7280',
        };
      })
      .sort((a, b) => b.value - a.value);
  }, [monthCategoryTotals.current, categoryMap]);

  const comparisonRows = useMemo(() => {
    const allIds = new Set<string>([
      ...monthCategoryTotals.current.keys(),
      ...monthCategoryTotals.previous.keys(),
    ]);
    return Array.from(allIds)
      .map((catId) => {
        const cat = categoryMap.get(catId);
        const cur = monthCategoryTotals.current.get(catId) ?? 0;
        const prev = monthCategoryTotals.previous.get(catId) ?? 0;
        const diff = cur - prev;
        const pct = prev > 0 ? Math.round((diff / prev) * 100) : null;
        return {
          id: catId,
          name: cat?.name ?? 'Diğer',
          current: cur,
          previous: prev,
          diff,
          pct,
        };
      })
      .sort((a, b) => b.current - a.current || b.previous - a.previous);
  }, [monthCategoryTotals, categoryMap]);

  return (
    <div className="ck-stack">
      <div className="ck-page-header">
        <div>
          <h1 className="ck-page-title">Analiz ve Raporlar</h1>
          <p className="ck-page-subtitle">
            Gelir-gider trendi ve kategori karşılaştırmaları (transfer ve varlık alımları hariç)
          </p>
        </div>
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
      </div>

      <Card
        title="Gelir ve Gider Trendi"
        action={
          <Tabs
            items={[
              { id: '6', label: '6 Ay' },
              { id: '12', label: '12 Ay' },
            ]}
            activeId={rangeMonths}
            onChange={(id) => setRangeMonths(id as '6' | '12')}
          />
        }
      >
        {hasTrendData ? (
          <BarChart
            data={trendData}
            ariaLabel={`Son ${rangeMonths} ay gelir ve gider trend grafiği`}
            height={240}
          />
        ) : (
          <EmptyState
            icon={<BarChart3 size={22} />}
            title="Trend verisi henüz oluşmadı"
            description="Gelir ve gider işlemleri eklendikçe aylık nakit akışı grafiği burada görünecektir."
          />
        )}
      </Card>

      <div className="ck-grid-2">
        <Card title={`${formatYearMonthTR(selectedYM)} Kategori Dağılımı`}>
          {donutSlices.length > 0 ? (
            <DonutChart
              slices={donutSlices}
              ariaLabel={`${formatYearMonthTR(selectedYM)} kategori gider dağılımı`}
              centerLabel={formatYearMonthTR(selectedYM)}
            />
          ) : (
            <EmptyState
              icon={<PieChart size={22} />}
              title="Bu ayda gider yok"
              description="Seçili ay için kaydedilmiş gider bulunmuyor."
            />
          )}
        </Card>

        <Card title={`Bu Ay vs Geçen Ay (${formatYearMonthTR(prevYM)})`}>
          {comparisonRows.length > 0 ? (
            <div className="ck-table-wrap">
              <table className="ck-table">
                <thead>
                  <tr>
                    <th>Kategori</th>
                    <th className="ck-table__num">Bu Ay</th>
                    <th className="ck-table__num">Geçen Ay</th>
                    <th className="ck-table__num">Fark</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonRows.map((row) => (
                    <tr key={row.id}>
                      <td>{row.name}</td>
                      <td className="ck-table__num num privacy-blur">
                        {formatTRY(row.current)}
                      </td>
                      <td className="ck-table__num num privacy-blur">
                        {formatTRY(row.previous)}
                      </td>
                      <td
                        className={`ck-table__num num privacy-blur ${
                          row.diff > 0
                            ? 'ck-amount--expense'
                            : row.diff < 0
                              ? 'ck-amount--income'
                              : ''
                        }`}
                      >
                        {row.diff > 0 ? '+' : ''}
                        {formatTRY(row.diff)}
                        {row.pct !== null ? ` (${row.pct > 0 ? '+' : ''}%${row.pct})` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={<BarChart3 size={22} />}
              title="Karşılaştırılacak veri yok"
              description="Bu ay veya geçen ay için gider verisi bulunamadı."
            />
          )}
        </Card>
      </div>
    </div>
  );
}
