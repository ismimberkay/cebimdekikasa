import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppDataProvider } from '../../app/AppDataContext';
import type { Transaction } from '../../core/types';
import { db } from '../../data/db';
import { ToastProvider } from '../../ui';
import { getPayeeSuggestions } from './payeeSuggestions';
import { TransactionModal } from './TransactionModal';

afterEach(async () => {
  await db.categories.clear();
  await db.accounts.clear();
  await db.transactions.clear();
  await db.settings.clear();
  await db.meta.clear();
});

describe('getPayeeSuggestions', () => {
  it('deduplicates payees case-insensitively and skips deleted or empty entries', () => {
    const txs: Transaction[] = [
      {
        id: '1',
        type: 'expense',
        amount: 100,
        date: '2025-06-01',
        accountId: 'acc_1',
        payee: 'Migros',
        createdAt: '2025-06-01T10:00:00.000Z',
        updatedAt: '2025-06-01T10:00:00.000Z',
      },
      {
        id: '2',
        type: 'expense',
        amount: 200,
        date: '2025-06-02',
        accountId: 'acc_1',
        payee: 'migros',
        createdAt: '2025-06-02T10:00:00.000Z',
        updatedAt: '2025-06-02T10:00:00.000Z',
      },
      {
        id: '3',
        type: 'expense',
        amount: 300,
        date: '2025-06-03',
        accountId: 'acc_1',
        payee: 'Silinmiş Yer',
        createdAt: '2025-06-03T10:00:00.000Z',
        updatedAt: '2025-06-03T10:00:00.000Z',
        deletedAt: '2025-06-03T12:00:00.000Z',
      },
      {
        id: '4',
        type: 'expense',
        amount: 400,
        date: '2025-06-04',
        accountId: 'acc_1',
        payee: '  Kahve Dünyası  ',
        createdAt: '2025-06-04T10:00:00.000Z',
        updatedAt: '2025-06-04T10:00:00.000Z',
      },
    ];

    expect(getPayeeSuggestions(txs)).toEqual(['Migros', 'Kahve Dünyası']);
  });
});

describe('TransactionModal inline category creation', () => {
  it('adds a new category inline without losing typed fields and auto-selects it', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <AppDataProvider>
          <TransactionModal open onClose={vi.fn()} />
        </AppDataProvider>
      </ToastProvider>,
    );

    const payeeInput = await screen.findByLabelText('Yer / Kişi');
    await user.type(payeeInput, 'Starbucks');

    await user.click(screen.getByRole('button', { name: 'Yeni kategori ekle' }));
    const catNameInput = screen.getByLabelText('Yeni kategori adı');
    await user.type(catNameInput, 'Kahve Molası');
    await user.click(screen.getByRole('button', { name: 'Ekle' }));

    await waitFor(() => {
      const catSelect = screen.getByLabelText('Kategori') as HTMLSelectElement;
      const selectedOption = catSelect.options[catSelect.selectedIndex];
      expect(selectedOption?.text).toBe('Kahve Molası');
    });

    expect(payeeInput).toHaveValue('Starbucks');
  });
});
