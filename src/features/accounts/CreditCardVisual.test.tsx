import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { AccountSchema } from '../../core/schema';
import type { Account } from '../../core/types';
import { CreditCardVisual } from './CreditCardVisual';

const FULL_CARD: Account = {
  id: 'card_1',
  name: 'Garanti Bonus',
  type: 'credit',
  currency: 'TRY',
  openingBalance: 0,
  credit: {
    limit: 5000000,
    cutoffDay: 15,
    dueOffsetDays: 10,
    brand: 'Visa',
    last4: '4321',
    expiry: '12/28',
    theme: 'emerald',
  },
};

const LEGACY_CARD: Account = {
  id: 'card_legacy',
  name: 'Eski Kart',
  type: 'credit',
  currency: 'TRY',
  openingBalance: 0,
  credit: {
    limit: 2000000,
    cutoffDay: 5,
    dueOffsetDays: 12,
  },
};

describe('CreditCardVisual', () => {
  it('renders front face details, theme class, and flips interactively on click and keyboard', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <CreditCardVisual account={FULL_CARD} availableLimit={3500000} usedDebt={1500000} />,
    );

    const cardButton = screen.getByRole('button', { name: /Garanti Bonus kredi kartı görseli/i });
    expect(cardButton).toHaveAttribute('aria-pressed', 'false');
    expect(cardButton).toHaveTextContent('VISA');
    expect(cardButton).toHaveTextContent('•••• •••• •••• 4321');
    expect(cardButton).toHaveTextContent('%30 kullanım');
    expect(container.querySelector('.ck-cc-card--emerald')).not.toBeNull();
    expect(cardButton.textContent).not.toMatch(/cvc|cvv/i);

    await user.click(cardButton);
    expect(cardButton).toHaveAttribute('aria-pressed', 'true');
    expect(cardButton).toHaveTextContent('12/28');
    expect(cardButton).toHaveTextContent('15. gün (+10g)');
    expect(cardButton).toHaveTextContent('***');

    cardButton.focus();
    await user.keyboard('{Enter}');
    expect(cardButton).toHaveAttribute('aria-pressed', 'false');
  });

  it('remains fully compatible with legacy cards lacking expiry, theme, brand, and last4', () => {
    expect(AccountSchema.safeParse(LEGACY_CARD).success).toBe(true);
    expect(AccountSchema.safeParse(FULL_CARD).success).toBe(true);

    const { container } = render(
      <CreditCardVisual account={LEGACY_CARD} availableLimit={2000000} usedDebt={0} />,
    );

    const cardButton = screen.getByRole('button', { name: /Eski Kart kredi kartı görseli/i });
    expect(container.querySelector('.ck-cc-card--navy')).not.toBeNull();
    expect(cardButton).toHaveTextContent('KART');
    expect(cardButton).toHaveTextContent('•••• •••• •••• ••••');
    expect(cardButton).toHaveTextContent('--/--');
  });
});
