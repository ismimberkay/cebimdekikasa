import { useEffect, useMemo, useState } from 'react';
import {
  PiggyBank,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { getTodayISO, useAppData } from '../../app/AppDataContext';
import { isValidISODate } from '../../core/dates';
import { maskDecimalQty } from '../../core/formatMasks';
import { formatTRY } from '../../core/money';
import type { AssetSide, AssetTrade, KnownAssetSymbol, Money } from '../../core/types';
import { db } from '../../data/db';
import { addTrade, removeTrade } from '../../data/repositories';
import { buildPortfolioCostHistory, calculatePortfolio, canSell } from '../../domain/portfolio';
import type { AssetPosition } from '../../domain/portfolio';
import {
  Badge,
  Button,
  Card,
  DateInput,
  EmptyState,
  Input,
  LineChart,
  Modal,
  MoneyInput,
  Select,
  StatCard,
  Tabs,
  useToast,
} from '../../ui';
import type { LineChartPoint } from '../../ui';

const SYMBOL_LABELS: Record<KnownAssetSymbol, string> = {
  XAU_G: 'Gram Altın (XAU)',
  USD: 'Amerikan Doları (USD)',
  EUR: 'Euro (EUR)',
  BTC: 'Bitcoin (BTC)',
};

const SYMBOL_OPTIONS: ReadonlyArray<{ value: KnownAssetSymbol; label: string }> = [
  { value: 'XAU_G', label: SYMBOL_LABELS.XAU_G },
  { value: 'USD', label: SYMBOL_LABELS.USD },
  { value: 'EUR', label: SYMBOL_LABELS.EUR },
  { value: 'BTC', label: SYMBOL_LABELS.BTC },
];

function getSymbolLabel(symbol: string): string {
  if (symbol in SYMBOL_LABELS) {
    return SYMBOL_LABELS[symbol as KnownAssetSymbol];
  }
  return symbol;
}

function formatQty(qty: number): string {
  return new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 8,
  }).format(qty);
}

function formatExactQty(qty: number): string {
  if (!Number.isFinite(qty) || qty <= 0) {
    return '0';
  }
  const fixed = qty.toFixed(8).replace(/\.?0+$/, '');
  return fixed.length > 0 ? fixed : '0';
}

interface TradeFormErrors {
  quantity?: string;
  unitPrice?: string;
  date?: string;
  cashAccountId?: string;
}

export function SavingsPage() {
  const {
    activeAccounts,
    assetTrades,
    marketPrices,
    marketPricesFetchedAt,
    marketPricesLoading,
    refresh,
    refreshMarketPrices,
  } = useAppData();
  const { showToast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AssetTrade | null>(null);

  const [side, setSide] = useState<AssetSide>('buy');
  const [symbol, setSymbol] = useState<string>('XAU_G');
  const [quantity, setQuantity] = useState('');
  const [unitPrice, setUnitPrice] = useState<Money | null>(null);
  const [date, setDate] = useState(() => getTodayISO());
  const [cashAccountId, setCashAccountId] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<TradeFormErrors>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (marketPricesFetchedAt === null) {
      void refreshMarketPrices(false);
    }
  }, [marketPricesFetchedAt, refreshMarketPrices]);

  const portfolio = useMemo(
    () => calculatePortfolio(assetTrades, marketPrices),
    [assetTrades, marketPrices],
  );

  const historyChartPoints = useMemo<LineChartPoint[]>(() => {
    const history = buildPortfolioCostHistory(assetTrades, portfolio.totalCurrentValue);
    return history.map((pt) => ({
      label: pt.label,
      value: pt.value,
      highlight: pt.isCurrentValue,
    }));
  }, [assetTrades, portfolio.totalCurrentValue]);

  const hasCurrentMarketPoint = historyChartPoints.some((pt) => pt.highlight);

  const modalSymbolOptions = useMemo(() => {
    if (SYMBOL_OPTIONS.some((opt) => opt.value === symbol)) {
      return [...SYMBOL_OPTIONS];
    }
    return [...SYMBOL_OPTIONS, { value: symbol, label: getSymbolLabel(symbol) }];
  }, [symbol]);

  const defaultCashAccountId = useMemo(
    () => activeAccounts.find((a) => a.type !== 'credit')?.id ?? activeAccounts[0]?.id ?? '',
    [activeAccounts],
  );

  const openTradeModal = (defaultSide: AssetSide = 'buy') => {
    setSide(defaultSide);
    setSymbol('XAU_G');
    setQuantity('');
    setUnitPrice(marketPrices.XAU_G ?? null);
    setDate(getTodayISO());
    setCashAccountId(defaultCashAccountId);
    setNote('');
    setErrors({});
    setModalOpen(true);
  };

  const openSellAllModal = (pos: AssetPosition) => {
    const normalizedQty = formatExactQty(pos.quantity);
    if (!canSell(assetTrades, pos.symbol, normalizedQty)) {
      return;
    }
    setSide('sell');
    setSymbol(pos.symbol);
    setQuantity(normalizedQty);
    setUnitPrice(pos.marketPrice ?? (pos.averageUnitCost > 0 ? pos.averageUnitCost : null));
    setDate(getTodayISO());
    setCashAccountId(defaultCashAccountId);
    setNote(`${getSymbolLabel(pos.symbol)} tüm pozisyon satışı`);
    setErrors({});
    setModalOpen(true);
  };

  const handleSymbolChange = (nextSymbol: string) => {
    setSymbol(nextSymbol);
    if (nextSymbol in SYMBOL_LABELS) {
      const live = marketPrices[nextSymbol as KnownAssetSymbol];
      if (live !== null && live !== undefined) {
        setUnitPrice(live);
      }
    }
  };

  const handleSaveTrade = async () => {
    const errs: TradeFormErrors = {};
    const rawQty = quantity.trim().replace(',', '.');
    const numericQty = Number(rawQty);
    const normalizedQty =
      rawQty.length > 0 && Number.isFinite(numericQty) && numericQty > 0
        ? formatExactQty(numericQty)
        : '';

    if (!normalizedQty || !Number.isFinite(numericQty) || numericQty <= 0) {
      errs.quantity = 'Geçerli bir pozitif miktar girin.';
    } else if (side === 'sell' && !canSell(assetTrades, symbol, normalizedQty)) {
      errs.quantity = 'Portföyünüzde bu miktarda satış yapabilecek varlık bulunmuyor.';
    }

    if (unitPrice === null || unitPrice <= 0) {
      errs.unitPrice = 'Geçerli bir birim fiyat girin.';
    }
    if (!isValidISODate(date)) {
      errs.date = 'Geçerli bir tarih girin.';
    }
    if (!cashAccountId) {
      errs.cashAccountId = 'Nakit hesabını seçin.';
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setSubmitting(true);
    try {
      await addTrade(db, {
        symbol,
        side,
        quantity: normalizedQty,
        unitPrice: unitPrice as Money,
        date,
        cashAccountId,
        ...(note.trim().length > 0 ? { note: note.trim() } : {}),
      });
      await refresh();
      setModalOpen(false);
      showToast({
        message: `${getSymbolLabel(symbol)} ${side === 'buy' ? 'alımı' : 'satımı'} kaydedildi.`,
        tone: 'success',
      });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'İşlem kaydedilemedi.',
        tone: 'danger',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    await removeTrade(db, deleteTarget.id);
    setDeleteTarget(null);
    await refresh();
    showToast({
      message: 'Varlık işlemi ve bağlı nakit hareketi silindi.',
      tone: 'danger',
    });
  };

  const formattedUpdatedAt = marketPricesFetchedAt
    ? new Intl.DateTimeFormat('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
      }).format(new Date(marketPricesFetchedAt))
    : 'Henüz güncellenmedi';

  return (
    <div className="ck-stack">
      <div className="ck-page-header">
        <div>
          <h1 className="ck-page-title">Birikimler ve Portföy</h1>
          <p className="ck-page-subtitle">
            Altın, döviz ve kripto varlık takibi · Son kur güncellemesi: {formattedUpdatedAt}
          </p>
        </div>
        <div className="ck-row">
          <Button
            variant="secondary"
            size="sm"
            disabled={marketPricesLoading}
            onClick={() => void refreshMarketPrices(true)}
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>{marketPricesLoading ? 'Yenileniyor...' : 'Fiyatları Yenile'}</span>
          </Button>
          <Button variant="primary" size="sm" onClick={() => openTradeModal('buy')}>
            <Plus size={16} aria-hidden="true" />
            <span>Alım / Satım Ekle</span>
          </Button>
        </div>
      </div>

      <div className="ck-grid-stats">
        <StatCard
          title="Toplam Maliyet"
          value={formatTRY(portfolio.totalCost)}
          tone="neutral"
          icon={<Wallet size={18} />}
          privateValue
        />
        <StatCard
          title="Güncel Portföy Değeri"
          value={
            portfolio.totalCurrentValue !== null
              ? formatTRY(portfolio.totalCurrentValue)
              : 'Bilinmiyor'
          }
          subtitle={
            portfolio.totalCurrentValue === null
              ? 'Bazı varlık fiyatları alınamadı'
              : 'Anlık piyasa fiyatlarıyla'
          }
          tone="brand"
          icon={<PiggyBank size={18} />}
          privateValue
        />
        <StatCard
          title="Gerçekleşmemiş K/Z"
          value={
            portfolio.totalUnrealizedPnL !== null
              ? formatTRY(portfolio.totalUnrealizedPnL)
              : 'Bilinmiyor'
          }
          tone={
            portfolio.totalUnrealizedPnL === null
              ? 'neutral'
              : portfolio.totalUnrealizedPnL >= 0
                ? 'success'
                : 'danger'
          }
          icon={
            portfolio.totalUnrealizedPnL !== null && portfolio.totalUnrealizedPnL < 0 ? (
              <TrendingDown size={18} />
            ) : (
              <TrendingUp size={18} />
            )
          }
          privateValue
        />
        <StatCard
          title="Gerçekleşmiş K/Z"
          value={formatTRY(portfolio.totalRealizedPnL)}
          tone={portfolio.totalRealizedPnL >= 0 ? 'success' : 'danger'}
          icon={<TrendingUp size={18} />}
          privateValue
        />
      </div>

      <Card title="Güncel Piyasa Fiyatları">
        <div className="ck-kv-grid ck-kv-grid--3">
          {SYMBOL_OPTIONS.map((opt) => {
            const price = marketPrices[opt.value];
            return (
              <div key={opt.value} className="ck-kv">
                <span className="ck-kv__label">{opt.label}</span>
                <span className="ck-kv__value num">
                  {price !== null && price !== undefined ? formatTRY(price) : 'Bilinmiyor'}
                </span>
              </div>
            );
          })}
        </div>
      </Card>

      <Card title="Portföy Maliyet Değişimi">
        <div className="ck-stack">
          {historyChartPoints.length > 0 && (
            <div className="ck-chart__legend">
              <span className="ck-chart__legend-item">
                <span className="ck-chart__dot ck-chart__dot--brand" aria-hidden="true" />
                <span>Toplam Maliyet</span>
              </span>
              {hasCurrentMarketPoint && (
                <span className="ck-chart__legend-item">
                  <span className="ck-chart__dot ck-chart__dot--income" aria-hidden="true" />
                  <span>Güncel Piyasa Değeri</span>
                </span>
              )}
            </div>
          )}
          <LineChart
            data={historyChartPoints}
            ariaLabel="Portföy maliyet ve güncel değer değişim grafiği"
            emptyMessage="Varlık alım işlemi eklediğinizde portföy maliyet değişim grafiği burada görünecektir."
          />
        </div>
      </Card>

      <Card title="Portföy Pozisyonları">
        {portfolio.positions.length > 0 ? (
          <div className="ck-table-wrap">
            <table className="ck-table">
              <thead>
                <tr>
                  <th>Varlık</th>
                  <th className="ck-table__num">Miktar</th>
                  <th className="ck-table__num">Ort. Maliyet</th>
                  <th className="ck-table__num">Güncel Fiyat</th>
                  <th className="ck-table__num">Güncel Değer</th>
                  <th className="ck-table__num">Açık K/Z</th>
                  <th className="ck-table__num">İşlem</th>
                </tr>
              </thead>
              <tbody>
                {portfolio.positions.map((pos) => {
                  const sellable =
                    pos.quantity > 0 &&
                    canSell(assetTrades, pos.symbol, formatExactQty(pos.quantity));
                  return (
                    <tr key={pos.symbol}>
                      <td>{getSymbolLabel(pos.symbol)}</td>
                      <td className="ck-table__num num privacy-blur">{formatQty(pos.quantity)}</td>
                      <td className="ck-table__num num privacy-blur">
                        {formatTRY(pos.averageUnitCost)}
                      </td>
                      <td className="ck-table__num num">
                        {pos.marketPrice !== null ? formatTRY(pos.marketPrice) : 'Bilinmiyor'}
                      </td>
                      <td className="ck-table__num num privacy-blur">
                        {pos.currentValue !== null ? formatTRY(pos.currentValue) : 'Bilinmiyor'}
                      </td>
                      <td
                        className={`ck-table__num num privacy-blur ${
                          pos.unrealizedPnL === null
                            ? ''
                            : pos.unrealizedPnL >= 0
                              ? 'ck-amount--income'
                              : 'ck-amount--expense'
                        }`}
                      >
                        {pos.unrealizedPnL !== null ? formatTRY(pos.unrealizedPnL) : 'Bilinmiyor'}
                      </td>
                      <td className="ck-table__num">
                        {sellable ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openSellAllModal(pos)}
                          >
                            Tümünü Sat
                          </Button>
                        ) : (
                          <span className="ck-muted">Kapalı</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<PiggyBank size={22} />}
            title="Henüz varlık kaydı yok"
            description="Altın, döviz veya BTC alım işlemi ekleyerek portföyünüzü takip edebilirsiniz."
            action={{ label: 'Alım Ekle', onClick: () => openTradeModal('buy') }}
          />
        )}
      </Card>

      <Card title="Alım / Satım Geçmişi">
        {assetTrades.length > 0 ? (
          <div className="ck-list">
            {assetTrades.map((trade) => {
              const total = Math.round(Number(trade.quantity) * trade.unitPrice);
              return (
                <div key={trade.id} className="ck-list-item">
                  <div className="ck-list-item__main">
                    <div className="ck-row" style={{ gap: 'var(--space-2)' }}>
                      <span className="ck-list-item__title">{getSymbolLabel(trade.symbol)}</span>
                      <Badge tone={trade.side === 'buy' ? 'brand' : 'success'}>
                        {trade.side === 'buy' ? 'Alım' : 'Satım'}
                      </Badge>
                    </div>
                    <div className="ck-list-item__meta">
                      <span className="num">{trade.date}</span>
                      <span>·</span>
                      <span className="num privacy-blur">
                        {trade.quantity} × {formatTRY(trade.unitPrice)}
                      </span>
                    </div>
                  </div>
                  <div className="ck-list-item__right">
                    <span className="ck-amount ck-amount--neutral num privacy-blur">
                      {formatTRY(total)}
                    </span>
                    <button
                      type="button"
                      className="ck-icon-btn"
                      aria-label="Varlık işlemini sil"
                      onClick={() => setDeleteTarget(trade)}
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
            icon={<PiggyBank size={22} />}
            title="İşlem geçmişi boş"
            description="Eklediğiniz tüm alım ve satım hareketleri burada listelenir."
          />
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Varlık Alım / Satım"
        size="sm"
        footer={
          <>
            <Button variant="secondary" disabled={submitting} onClick={() => setModalOpen(false)}>
              Vazgeç
            </Button>
            <Button variant="primary" disabled={submitting} onClick={() => void handleSaveTrade()}>
              Kaydet
            </Button>
          </>
        }
      >
        <div className="ck-stack">
          <Tabs
            items={[
              { id: 'buy', label: 'Alım' },
              { id: 'sell', label: 'Satım' },
            ]}
            activeId={side}
            onChange={(id) => {
              setSide(id as AssetSide);
              setErrors({});
            }}
          />
          <Select
            label="Varlık"
            options={modalSymbolOptions}
            value={symbol}
            onChange={(e) => handleSymbolChange(e.target.value)}
          />
          <div className="ck-form-grid ck-form-grid--2">
            <Input
              label="Miktar"
              type="text"
              inputMode="decimal"
              placeholder="Örn. 2.5"
              value={quantity}
              onChange={(e) => setQuantity(maskDecimalQty(e.target.value, 8))}
              error={errors.quantity}
              required
            />
            <MoneyInput
              label="Birim Fiyat"
              value={unitPrice}
              onChange={setUnitPrice}
              error={errors.unitPrice}
              required
            />
          </div>
          <div className="ck-form-grid ck-form-grid--2">
            <DateInput
              label="Tarih"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              error={errors.date}
              required
            />
            <Select
              label="Nakit Hesabı"
              options={activeAccounts.map((a) => ({ value: a.id, label: a.name }))}
              value={cashAccountId}
              onChange={(e) => setCashAccountId(e.target.value)}
              error={errors.cashAccountId}
              placeholder="Hesap seçin"
              required
            />
          </div>
          <Input
            label="Not (Opsiyonel)"
            placeholder="Opsiyonel açıklama"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Varlık İşlemini Sil"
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
          Bu varlık işlemi ve buna bağlı nakit hesabı hareketi birlikte silinecektir. Devam etmek
          istiyor musunuz?
        </p>
      </Modal>
    </div>
  );
}
