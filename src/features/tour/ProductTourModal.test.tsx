import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProductTourModal } from './ProductTourModal';

afterEach(() => {
  vi.restoreAllMocks();
});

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
    expect(onNavigate).toHaveBeenCalledWith('dashboard');

    await user.click(screen.getByRole('button', { name: 'İleri' }));
    expect(dialog).toHaveTextContent('Adım 2 / 8');

    await user.click(screen.getByRole('button', { name: 'İleri' }));
    expect(dialog).toHaveTextContent('Adım 3 / 8');
    expect(onNavigate).toHaveBeenCalledWith('transactions');

    await user.click(screen.getByRole('button', { name: 'İleri' }));
    expect(dialog).toHaveTextContent('Adım 4 / 8');
    expect(onNavigate).toHaveBeenCalledWith('settings');
    expect(
      screen.getByRole('button', { name: 'Temel Bilgiler Yeterli, Bitir' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Detaylı Özelliklere Geç' }));
    expect(dialog).toHaveTextContent('Bölüm 2 · Detaylar');
    expect(dialog).toHaveTextContent('Adım 5 / 8');
    expect(onNavigate).toHaveBeenCalledWith('accounts');

    await user.click(screen.getByRole('button', { name: 'İleri' }));
    expect(onNavigate).toHaveBeenCalledWith('budgets');
    await user.click(screen.getByRole('button', { name: 'İleri' }));
    expect(onNavigate).toHaveBeenCalledWith('savings');
    await user.click(screen.getByRole('button', { name: 'İleri' }));
    expect(dialog).toHaveTextContent('Adım 8 / 8');
    expect(onNavigate).toHaveBeenCalledWith('settings');

    await user.click(screen.getByRole('button', { name: 'Rehber & SSS Sayfasına Git' }));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenLastCalledWith('guide');
  });

  it('can finish at the end of Phase 1, skip with Atla, or close with Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onComplete = vi.fn();

    const { rerender } = render(
      <ProductTourModal
        open
        initialStep={3}
        onClose={onClose}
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
        onClose={onClose}
        onComplete={onComplete}
        onNavigate={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Atla' }));
    expect(onComplete).toHaveBeenCalledTimes(2);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders spotlight cutout around visible target element and falls back when target is missing', async () => {
    const scrollIntoViewMock = vi.fn();
    const targetEl = document.createElement('div');
    targetEl.setAttribute('data-tour', 'dashboard-stats');
    targetEl.scrollIntoView = scrollIntoViewMock;
    targetEl.getBoundingClientRect = () =>
      ({
        top: 120,
        left: 280,
        width: 400,
        height: 120,
        right: 680,
        bottom: 240,
        x: 280,
        y: 120,
        toJSON: () => ({}),
      }) as DOMRect;
    document.body.appendChild(targetEl);

    try {
      const { rerender } = render(
        <ProductTourModal
          open
          initialStep={0}
          onClose={vi.fn()}
          onComplete={vi.fn()}
          onNavigate={vi.fn()}
        />,
      );

      await waitFor(() => {
        expect(document.querySelector('[data-tour-spotlight="true"]')).toBeInTheDocument();
      });
      expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);

      targetEl.remove();
      rerender(
        <ProductTourModal
          open
          initialStep={5}
          onClose={vi.fn()}
          onComplete={vi.fn()}
          onNavigate={vi.fn()}
        />,
      );

      await waitFor(() => {
        expect(document.querySelector('[data-tour-spotlight="true"]')).not.toBeInTheDocument();
      });
      expect(document.querySelector('.ck-tour-backdrop--fallback')).toBeInTheDocument();
    } finally {
      targetEl.remove();
    }
  });
});
