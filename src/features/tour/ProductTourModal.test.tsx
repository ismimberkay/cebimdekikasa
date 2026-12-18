import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ProductTourModal } from './ProductTourModal';

describe('ProductTourModal', () => {
  it('walks through Phase 1, offers choice at step 4, continues to Phase 2, and navigates to guide at step 8', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onComplete = vi.fn();
    const onNavigate = vi.fn();

    render(
      <ProductTourModal
        open
        initialStep={0}
        onClose={onClose}
        onComplete={onComplete}
        onNavigate={onNavigate}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAccessibleName('Cebimdeki Kasa Turu');
    expect(dialog).toHaveTextContent('Bölüm 1 · Temel');
    expect(dialog).toHaveTextContent('Adım 1 / 8');

    await user.click(screen.getByRole('button', { name: 'İleri' }));
    expect(dialog).toHaveTextContent('Adım 2 / 8');

    await user.click(screen.getByRole('button', { name: 'İleri' }));
    expect(dialog).toHaveTextContent('Adım 3 / 8');

    await user.click(screen.getByRole('button', { name: 'İleri' }));
    expect(dialog).toHaveTextContent('Adım 4 / 8');
    expect(
      screen.getByRole('button', { name: 'Temel Bilgiler Yeterli, Bitir' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Detaylı Özelliklere Geç' }));
    expect(dialog).toHaveTextContent('Bölüm 2 · Detaylar');
    expect(dialog).toHaveTextContent('Adım 5 / 8');

    await user.click(screen.getByRole('button', { name: 'İleri' }));
    await user.click(screen.getByRole('button', { name: 'İleri' }));
    await user.click(screen.getByRole('button', { name: 'İleri' }));
    expect(dialog).toHaveTextContent('Adım 8 / 8');

    await user.click(screen.getByRole('button', { name: 'Rehber & SSS Sayfasına Git' }));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledWith('guide');
  });

  it('can finish at the end of Phase 1 or skip at any step', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();

    const { rerender } = render(
      <ProductTourModal
        open
        initialStep={3}
        onClose={vi.fn()}
        onComplete={onComplete}
        onNavigate={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Temel Bilgiler Yeterli, Bitir' }));
    expect(onComplete).toHaveBeenCalledTimes(1);

    rerender(
      <ProductTourModal
        open
        initialStep={0}
        onClose={vi.fn()}
        onComplete={onComplete}
        onNavigate={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Atla' }));
    expect(onComplete).toHaveBeenCalledTimes(2);
  });

  it('navigates background route preview when requested', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();

    render(
      <ProductTourModal
        open
        initialStep={2}
        onClose={vi.fn()}
        onComplete={vi.fn()}
        onNavigate={onNavigate}
      />,
    );

    await user.click(
      screen.getByRole('button', { name: 'İşlemler sayfasını arka planda göster' }),
    );
    expect(onNavigate).toHaveBeenCalledWith('transactions');
  });
});
