import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GuidePage } from './GuidePage';

describe('GuidePage', () => {
  it('starts basic or detailed tour and exposes support contact links', async () => {
    const user = userEvent.setup();
    const onStartTour = vi.fn();

    render(
      <GuidePage
        onNavigate={vi.fn()}
        onQuickAdd={vi.fn()}
        onStartTour={onStartTour}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Uygulama Turunu Başlat' }));
    expect(onStartTour).toHaveBeenCalledWith(0);

    await user.click(screen.getByRole('button', { name: 'Detaylı Tura Atla' }));
    expect(onStartTour).toHaveBeenCalledWith(4);

    const mailLink = screen.getByRole('link', { name: 'berkaymanci@gmail.com' });
    expect(mailLink).toHaveAttribute(
      'href',
      'mailto:berkaymanci@gmail.com?subject=Cebimdeki%20Kasa%20Destek',
    );
  });

  it('filters FAQ items with search, toggles accessible accordion, and shows EmptyState on no match', async () => {
    const user = userEvent.setup();

    render(
      <GuidePage onNavigate={vi.fn()} onQuickAdd={vi.fn()} onStartTour={vi.fn()} />,
    );

    const searchInput = screen.getByLabelText('SSS içinde ara');
    await user.type(searchInput, 'CVC');

    const cvcQuestion = screen.getByRole('button', {
      name: /Kart güvenlik kodum \(CVC \/ CVV\) isteniyor mu\?/,
    });
    expect(cvcQuestion).toHaveAttribute('aria-expanded', 'false');

    await user.click(cvcQuestion);
    expect(cvcQuestion).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/hiçbir zaman tam kart numarası/i)).toBeVisible();

    await user.clear(searchInput);
    await user.type(searchInput, 'bulunamayacak-kelime-xyz');
    expect(screen.getByText('Eşleşen soru bulunamadı')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Aramayı Temizle' }));
    expect(searchInput).toHaveValue('');
  });
});
