import { useEffect, useMemo, useState } from 'react';
import { getTodayISO, useAppData } from '../../app/AppDataContext';
import { isValidISODate } from '../../core/dates';
import { formatTRY } from '../../core/money';
import type { Money, Transaction, TransactionType } from '../../core/types';
import { db } from '../../data/db';
import {
  createInstallments,
  createTransaction,
  updateTransaction,
} from '../../data/repositories';
import { Button, DateInput, Input, Modal, MoneyInput, Select, Tabs, useToast } from '../../ui';

export interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  editingTransaction?: Transaction | null;
  defaultType?: TransactionType;
  defaultAccountId?: string;
}

const TYPE_TABS = [
  { id: 'expense', label: 'Gider' },
  { id: 'income', label: 'Gelir' },
  { id: 'transfer', label: 'Transfer' },
];

interface FormErrors {
  amount?: string;
  accountId?: string;
  toAccountId?: string;
  date?: string;
  installmentCount?: string;
}

export function TransactionModal({
  open,
  onClose,
  editingTransaction = null,
  defaultType = 'expense',
  defaultAccountId,
}: TransactionModalProps) {
  const { accounts, activeAccounts, categories, refresh } = useAppData();
  const { showToast } = useToast();

  const [type, setType] = useState<TransactionType>(defaultType);
  const [amount, setAmount] = useState<Money | null>(null);
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(() => getTodayISO());
  const [payee, setPayee] = useState('');
  const [note, setNote] = useState('');
  const [installmentCount, setInstallmentCount] = useState('1');
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const selectableAccounts = useMemo(() => {
    const list = [...activeAccounts];
    if (editingTransaction) {
      for (const id of [editingTransaction.accountId, editingTransaction.toAccountId]) {
        if (id && !list.some((acc) => acc.id === id)) {
          const found = accounts.find((acc) => acc.id === id);
          if (found) {
            list.push(found);
          }
        }
      }
    }
    return list;
  }, [accounts, activeAccounts, editingTransaction]);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.kind === (type === 'income' ? 'income' : 'expense')),
    [categories, type],
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    setErrors({});
    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmount(editingTransaction.amount);
      setAccountId(editingTransaction.accountId);
      setToAccountId(editingTransaction.toAccountId ?? '');
      setCategoryId(editingTransaction.categoryId ?? '');
      setDate(editingTransaction.date);
      setPayee(editingTransaction.payee ?? '');
      setNote(editingTransaction.note ?? '');
      setInstallmentCount('1');
    } else {
      const preferredAccount =
        defaultAccountId && activeAccounts.some((acc) => acc.id === defaultAccountId)
          ? defaultAccountId
          : (activeAccounts[0]?.id ?? '');
      const secondAccount =
        activeAccounts.find((acc) => acc.id !== preferredAccount)?.id ?? '';
      const defaultCat = categories.find(
        (c) => c.kind === (defaultType === 'income' ? 'income' : 'expense'),
      )?.id;
      setType(defaultType);
      setAmount(null);
      setAccountId(preferredAccount);
      setToAccountId(secondAccount);
      setCategoryId(defaultType === 'transfer' ? '' : (defaultCat ?? ''));
      setDate(getTodayISO());
      setPayee('');
      setNote('');
      setInstallmentCount('1');
    }
  }, [open, editingTransaction, defaultType, defaultAccountId, activeAccounts, categories]);

  const selectedAccount = useMemo(
    () => selectableAccounts.find((a) => a.id === accountId),
    [selectableAccounts, accountId],
  );

  const showInstallments =
    !editingTransaction && type === 'expense' && selectedAccount?.type === 'credit';

  const handleTypeChange = (nextId: string) => {
    const nextType = nextId as TransactionType;
    setType(nextType);
    setErrors({});
    if (nextType === 'transfer') {
      setCategoryId('');
      if (!toAccountId || toAccountId === accountId) {
        const other = selectableAccounts.find((a) => a.id !== accountId);
        setToAccountId(other?.id ?? '');
      }
    } else {
      const matchingCats = categories.filter((c) => c.kind === nextType);
      if (!matchingCats.some((c) => c.id === categoryId)) {
        setCategoryId(matchingCats[0]?.id ?? '');
      }
    }
  };

  const handleSubmit = async () => {
    const nextErrors: FormErrors = {};

    if (amount === null || !Number.isFinite(amount) || amount <= 0) {
      nextErrors.amount = 'Lütfen 0 TL üzerinde geçerli bir tutar girin.';
    }
    if (!accountId) {
      nextErrors.accountId = 'Lütfen bir hesap seçin.';
    }
    if (type === 'transfer') {
      if (!toAccountId) {
        nextErrors.toAccountId = 'Lütfen hedef hesap seçin.';
      } else if (toAccountId === accountId) {
        nextErrors.toAccountId = 'Kaynak ve hedef hesap aynı olamaz.';
      }
    }
    if (!isValidISODate(date)) {
      nextErrors.date = 'Geçerli bir tarih girin.';
    }

    const parsedInst = Number.parseInt(installmentCount, 10);
    if (showInstallments && (!Number.isInteger(parsedInst) || parsedInst < 1 || parsedInst > 24)) {
      nextErrors.installmentCount = 'Taksit sayısı 1 ile 24 arasında olmalıdır.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const safeAmount = amount as Money;
    const trimmedPayee = payee.trim();
    const trimmedNote = note.trim();

    setSubmitting(true);
    try {
      if (editingTransaction) {
        await updateTransaction(db, editingTransaction.id, {
          type,
          amount: safeAmount,
          date,
          accountId,
          toAccountId: type === 'transfer' ? toAccountId : undefined,
          categoryId: type === 'transfer' ? undefined : categoryId || undefined,
          payee: trimmedPayee.length > 0 ? trimmedPayee : undefined,
          note: trimmedNote.length > 0 ? trimmedNote : undefined,
        });
        await refresh();
        onClose();
        showToast({
          message: 'İşlem güncellendi.',
          tone: 'success',
        });
      } else if (showInstallments && parsedInst > 1) {
        await createInstallments(db, {
          totalAmount: safeAmount,
          count: parsedInst,
          startDate: date,
          accountId,
          ...(categoryId ? { categoryId } : {}),
          ...(trimmedPayee.length > 0 ? { payee: trimmedPayee } : {}),
          ...(trimmedNote.length > 0 ? { note: trimmedNote } : {}),
        });
        await refresh();
        onClose();
        showToast({
          message: `${parsedInst} taksit (${formatTRY(safeAmount)}) kaydedildi.`,
          tone: 'success',
        });
      } else {
        await createTransaction(db, {
          type,
          amount: safeAmount,
          date,
          accountId,
          ...(type === 'transfer' ? { toAccountId } : {}),
          ...(type !== 'transfer' && categoryId ? { categoryId } : {}),
          ...(trimmedPayee.length > 0 ? { payee: trimmedPayee } : {}),
          ...(trimmedNote.length > 0 ? { note: trimmedNote } : {}),
        });
        await refresh();
        onClose();
        showToast({
          message: `${formatTRY(safeAmount)} işlem kaydedildi.`,
          tone: 'success',
        });
      }
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : 'İşlem kaydedilemedi.',
        tone: 'danger',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const accountOptions = selectableAccounts.map((acc) => ({
    value: acc.id,
    label: acc.archived ? `${acc.name} (Arşiv)` : acc.name,
  }));

  const categoryOptions = filteredCategories.map((cat) => ({
    value: cat.id,
    label: cat.name,
  }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingTransaction ? 'İşlemi Düzenle' : 'Hızlı İşlem Ekle'}
      size="sm"
      footer={
        <>
          <Button variant="secondary" disabled={submitting} onClick={onClose}>
            Vazgeç
          </Button>
          <Button variant="primary" disabled={submitting} onClick={() => void handleSubmit()}>
            {editingTransaction ? 'Güncelle' : 'Kaydet'}
          </Button>
        </>
      }
    >
      <div className="ck-stack">
        <Tabs items={TYPE_TABS} activeId={type} onChange={handleTypeChange} />

        <MoneyInput
          label="Tutar"
          value={amount}
          onChange={setAmount}
          error={errors.amount}
          hint="Örn. 1.500 veya 12,50"
          required
        />

        <div className="ck-form-grid ck-form-grid--2">
          <Select
            label={type === 'transfer' ? 'Kaynak Hesap' : 'Hesap'}
            options={accountOptions}
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            error={errors.accountId}
            placeholder="Hesap seçin"
            required
          />

          {type === 'transfer' ? (
            <Select
              label="Hedef Hesap"
              options={accountOptions.filter((opt) => opt.value !== accountId)}
              value={toAccountId}
              onChange={(e) => setToAccountId(e.target.value)}
              error={errors.toAccountId}
              placeholder="Hedef hesap seçin"
              required
            />
          ) : (
            <Select
              label="Kategori"
              options={categoryOptions}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              placeholder="Kategori seçin"
            />
          )}
        </div>

        <div className="ck-form-grid ck-form-grid--2">
          <DateInput
            label="Tarih"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            error={errors.date}
            required
          />

          {showInstallments && (
            <Input
              label="Taksit Sayısı (1–24)"
              type="number"
              min={1}
              max={24}
              value={installmentCount}
              onChange={(e) => setInstallmentCount(e.target.value)}
              error={errors.installmentCount}
            />
          )}
        </div>

        <Input
          label="Yer / Kişi"
          placeholder={type === 'transfer' ? 'Örn. Kart Borç Ödemesi' : 'Örn. Migros'}
          value={payee}
          onChange={(e) => setPayee(e.target.value)}
        />

        <Input
          label="Açıklama / Not"
          placeholder="Opsiyonel detay"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
    </Modal>
  );
}
