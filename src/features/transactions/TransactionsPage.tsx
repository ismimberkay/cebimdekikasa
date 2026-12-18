import { useMemo, useState } from 'react';
import type { RefObject } from 'react';
import { ClipboardCopy, Inbox, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { useAppData } from '../../app/AppDataContext';
import { compareISODate, isValidISODate } from '../../core/dates';
import { formatTRY } from '../../core/money';
import type { Money, Transaction, TransactionType } from '../../core/types';
import { exportTransactionsTSV } from '../../data/backup';
import { copyTextToClipboard } from '../../data/clipboard';
import { db } from '../../data/db';
import {
  hardDeleteTransaction,
  restoreFromTrash,
  softDeleteTransaction,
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

export interface TransactionsPageProps {
  onQuickAdd: () => void;
  onEditTransaction: (tx: Transaction) => void;
  searchInputRef?: RefObject<HTMLInputElement | null>;
}

export function TransactionsPage({
  onQuickAdd,
  onEditTransaction,
  searchInputRef,
}: TransactionsPageProps) {
  const { accounts, categories, transactions, deletedTransactions, refresh } = useAppData();
  const { showToast } = useToast();

  const [viewTab, setViewTab] = useState<'active' | 'trash'>('active');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [accountFilter, setAccountFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [minAmount, setMinAmount] = useState<Money | null>(null);
  const [maxAmount, setMaxAmount] = useState<Money | null>(null);
  const [hardDeleteTarget, setHardDeleteTarget] = useState<Transaction | null>(null);

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts],
  );
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const hasFilters =
    search.trim().length > 0 ||
    typeFilter !== 'all' ||
    accountFilter !== '' ||
    categoryFilter !== '' ||
    startDate !== '' ||
    endDate !== '' ||
    minAmount !== null ||
    maxAmount !== null;

  const clearFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setAccountFilter('');
    setCategoryFilter('');
    setStartDate('');
    setEndDate('');
    setMinAmount(null);
    setMaxAmount(null);
  };

  const filteredActive = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) {
        return false;
      }
      if (accountFilter && tx.accountId !== accountFilter && tx.toAccountId !== accountFilter) {
        return false;
      }
      if (categoryFilter && tx.categoryId !== categoryFilter) {
        return false;
      }
      if (startDate && isValidISODate(startDate) && compareISODate(tx.date, startDate) < 0) {
        return false;
      }
      if (endDate && isValidISODate(endDate) && compareISODate(tx.date, endDate) > 0) {
        return false;
      }
      if (minAmount !== null && tx.amount < minAmount) {
        return false;
      }
      if (maxAmount !== null && tx.amount > maxAmount) {
        return false;
      }
      if (q.length > 0) {
        const catName = tx.categoryId ? (categoryMap.get(tx.categoryId)?.name ?? '') : '';
        const accName = accountMap.get(tx.accountId)?.name ?? '';
        const toAccName = tx.toAccountId ? (accountMap.get(tx.toAccountId)?.name ?? '') : '';
        const haystack = [tx.payee ?? '', tx.note ?? '', catName, accName, toAccName]
          .join(' ')
          .toLocaleLowerCase('tr-TR');
        if (!haystack.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [
    transactions,
    search,
    typeFilter,
    accountFilter,
    categoryFilter,
    startDate,
    endDate,
    minAmount,
    maxAmount,
    categoryMap,
    accountMap,
  ]);

  const handleSoftDelete = async (tx: Transaction) => {
    await softDeleteTransaction(db, tx.id);
    await refresh();
    showToast({
      message: 'İşlem çöp kutusuna taşındı.',
      tone: 'neutral',
      durationMs: 5000,
      action: {
        label: 'Geri Al',
        onClick: () => {
          void (async () => {
            await restoreFromTrash(db, tx.id);
            await refresh();
            showToast({ message: 'İşlem geri yüklendi.', tone: 'success' });
          })();
        },
      },
    });
  };

  const handleRestore = async (tx: Transaction) => {
    await restoreFromTrash(db, tx.id);
    await refresh();
    showToast({ message: 'İşlem geri yüklendi.', tone: 'success' });
  };

  const handleConfirmHardDelete = async () => {
    if (!hardDeleteTarget) {
      return;
    }
    await hardDeleteTransaction(db, hardDeleteTarget.id);
    setHardDeleteTarget(null);
    await refresh();
    showToast({ message: 'İşlem kalıcı olarak silindi.', tone: 'danger' });
  };

  const handleCopySheetsTsv = async () => {
    const source = viewTab === 'active' ? filteredActive : transactions;
    const tsv = exportTransactionsTSV(source, accounts, categories);
    const ok = await copyTextToClipboard(tsv);
    if (ok) {
      showToast({
        message: `Google Sheets'e yapıştırmak için panoya kopyalandı (${source.length} işlem).`,
        tone: 'success',
      });
    } else {
      showToast({
        message: 'Panoya kopyalama başarısız oldu.',
        tone: 'danger',
      });
    }
  };

  const viewTabs = [
    { id: 'active', label: 'Aktif İşlemler', badge: transactions.length },
    { id: 'trash', label: 'Çöp Kutusu', badge: deletedTransactions.length },
  ];

  const typeOptions = [
    { value: 'all', label: 'Tümü' },
    { value: 'expense', label: 'Gider' },
    { value: 'income', label: 'Gelir' },
    { value: 'transfer', label: 'Transfer' },
  ];

  const accountOptions = [
    { value: '', label: 'Tüm Hesaplar' },
    ...accounts.map((a) => ({ value: a.id, label: a.name })),
  ];

  const categoryOptions = [
    { value: '', label: 'Tüm Kategoriler' },
    ...categories.map((c) => ({ value: c.id, label: c.name })),
  ];

  return (
    <div className="ck-stack">
      <div className="ck-page-header">
        <div>
          <h1 className="ck-page-title">İşlemler</h1>
          <p className="ck-page-subtitle">Tüm gelir, gider ve transfer hareketleri</p>
        </div>
        <div className="ck-row">
          <Tabs
            items={viewTabs}
            activeId={viewTab}
            onChange={(id) => setViewTab(id as 'active' | 'trash')}
          />
          <Button variant="secondary" size="sm" onClick={() => void handleCopySheetsTsv()}>
            <ClipboardCopy size={15} aria-hidden="true" />
            <span>Google Sheets&apos;e Kopyala</span>
          </Button>
          <Button variant="primary" size="sm" onClick={onQuickAdd}>
            Yeni İşlem
          </Button>
        </div>
      </div>

      {viewTab === 'active' ? (
        <>
          <Card title="Arama ve Filtreler">
            <div className="ck-stack">
              <div className="ck-filters">
                <Input
                  ref={searchInputRef}
                  label="Ara"
                  placeholder="Yer, not, kategori veya hesap..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <Select
                  label="İşlem Türü"
                  options={typeOptions}
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}
                />
                <Select
                  label="Hesap"
                  options={accountOptions}
                  value={accountFilter}
                  onChange={(e) => setAccountFilter(e.target.value)}
                />
                <Select
                  label="Kategori"
                  options={categoryOptions}
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                />
              </div>

              <div className="ck-filters">
                <DateInput
                  label="Başlangıç Tarihi"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
                <DateInput
                  label="Bitiş Tarihi"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
                <MoneyInput label="Min Tutar" value={minAmount} onChange={setMinAmount} />
                <MoneyInput label="Max Tutar" value={maxAmount} onChange={setMaxAmount} />
              </div>

              {hasFilters && (
                <div className="ck-row">
                  <Button variant="ghost" size="sm" onClick={clearFilters}>
                    <X size={14} aria-hidden="true" />
                    <span>Filtreleri Temizle</span>
                  </Button>
                  <span className="ck-muted num">{filteredActive.length} sonuç listeleniyor</span>
                </div>
              )}
            </div>
          </Card>

          <Card title="İşlem Listesi">
            {filteredActive.length > 0 ? (
              <div className="ck-list">
                {filteredActive.map((tx) => {
                  const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                  const acc = accountMap.get(tx.accountId);
                  const toAcc = tx.toAccountId ? accountMap.get(tx.toAccountId) : undefined;
                  const sign = tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '';
                  return (
                    <div
                      key={tx.id}
                      className="ck-list-item ck-list-item--clickable"
                      role="button"
                      tabIndex={0}
                      onClick={() => onEditTransaction(tx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onEditTransaction(tx);
                        }
                      }}
                    >
                      <div className="ck-list-item__main">
                        <span className="ck-list-item__title">
                          {tx.payee || cat?.name || (tx.type === 'transfer' ? 'Transfer' : 'İşlem')}
                          {tx.installment && (
                            <span className="ck-muted num">
                              {' '}
                              ({tx.installment.index}/{tx.installment.count})
                            </span>
                          )}
                        </span>
                        <div className="ck-list-item__meta">
                          <span className="num">{tx.date}</span>
                          <span>·</span>
                          <span>
                            {tx.type === 'transfer' && toAcc
                              ? `${acc?.name ?? ''} → ${toAcc.name}`
                              : (acc?.name ?? '')}
                          </span>
                          {cat && <Badge tone="neutral">{cat.name}</Badge>}
                          {tx.note && <span>· {tx.note}</span>}
                        </div>
                      </div>
                      <div className="ck-list-item__right">
                        <span className={`ck-amount ck-amount--${tx.type} num privacy-blur`}>
                          {sign}
                          {formatTRY(tx.amount)}
                        </span>
                        <button
                          type="button"
                          className="ck-icon-btn"
                          aria-label="İşlemi sil"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleSoftDelete(tx);
                          }}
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
                icon={hasFilters ? <Search size={22} /> : <Inbox size={22} />}
                title={hasFilters ? 'Eşleşen işlem bulunamadı' : 'Henüz işlem yok'}
                description={
                  hasFilters
                    ? 'Arama kriterlerinizi veya tarih aralığınızı genişleterek tekrar deneyin.'
                    : 'İlk gelir veya gider kaydınızı ekleyin.'
                }
                action={
                  hasFilters
                    ? { label: 'Filtreleri Temizle', onClick: clearFilters }
                    : { label: 'İşlem Ekle', onClick: onQuickAdd }
                }
              />
            )}
          </Card>
        </>
      ) : (
        <Card title="Çöp Kutusu">
          <div className="ck-stack">
            <p className="ck-muted">
              Silinen işlemler 30 gün sonra otomatik olarak kalıcı silinir.
            </p>
            {deletedTransactions.length > 0 ? (
            <div className="ck-list">
              {deletedTransactions.map((tx) => {
                const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                const acc = accountMap.get(tx.accountId);
                return (
                  <div key={tx.id} className="ck-list-item">
                    <div className="ck-list-item__main">
                      <span className="ck-list-item__title">
                        {tx.payee || cat?.name || 'İşlem'}
                      </span>
                      <div className="ck-list-item__meta">
                        <span className="num">{tx.date}</span>
                        <span>·</span>
                        <span>{acc?.name ?? ''}</span>
                        {cat && <Badge tone="neutral">{cat.name}</Badge>}
                      </div>
                    </div>
                    <div className="ck-list-item__right">
                      <span className={`ck-amount ck-amount--${tx.type} num privacy-blur`}>
                        {formatTRY(tx.amount)}
                      </span>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleRestore(tx)}
                      >
                        <RotateCcw size={14} aria-hidden="true" />
                        <span>Geri Yükle</span>
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setHardDeleteTarget(tx)}
                      >
                        Kalıcı Sil
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<Trash2 size={22} />}
              title="Çöp kutusu boş"
              description="Silinen işlemler burada 30 gün boyunca saklanır ve geri yüklenebilir."
            />
          )}
          </div>
        </Card>
      )}

      <Modal
        open={hardDeleteTarget !== null}
        onClose={() => setHardDeleteTarget(null)}
        title="Kalıcı Silme Onayı"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setHardDeleteTarget(null)}>
              Vazgeç
            </Button>
            <Button variant="danger" onClick={() => void handleConfirmHardDelete()}>
              Kalıcı Olarak Sil
            </Button>
          </>
        }
      >
        <p className="ck-muted">
          Bu işlem kalıcı olarak silinecek ve geri alınamayacaktır. Devam etmek istiyor musunuz?
        </p>
      </Modal>
    </div>
  );
}
