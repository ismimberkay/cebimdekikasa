import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AssetTrade } from '../../core/types';
import { buildPortfolioCostHistory } from '../../domain/portfolio';
import { LineChart } from './LineChart';

describe('LineChart & portfolio cost history', () => {
  it('renders empty state message when data is empty', () => {
    render(
      <LineChart
        data={[]}
        ariaLabel="Portföy grafiği"
        emptyMessage="Henüz portföy verisi yok."
      />,
    );

    expect(screen.getByText('Henüz portföy verisi yok.')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Portföy grafiği' })).toBeNull();
  });

  it('renders accessible SVG with plotted points and highlighted current market value', () => {
    const { container } = render(
      <LineChart
        data={[
          { label: '01.05', value: 600000 },
          { label: '15.05', value: 900000 },
          { label: 'Güncel', value: 1050000, highlight: true },
        ]}
        ariaLabel="Portföy maliyet grafiği"
      />,
    );

    const svg = screen.getByRole('img', { name: 'Portföy maliyet grafiği' });
    expect(svg).toBeInTheDocument();
    expect(container.querySelectorAll('circle')).toHaveLength(3);
    expect(svg).toHaveTextContent('01.05');
    expect(svg).toHaveTextContent('Güncel');
  });

  it('builds chronological cost history with weighted-average deduction on sells and appends current value', () => {
    const trades: AssetTrade[] = [
      {
        id: 't2',
        symbol: 'XAU_G',
        side: 'sell',
        quantity: '1',
        unitPrice: 400000,
        date: '2025-05-10',
        cashTxId: 'tx_2',
      },
      {
        id: 't1',
        symbol: 'XAU_G',
        side: 'buy',
        quantity: '2',
        unitPrice: 300000,
        date: '2025-05-01',
        cashTxId: 'tx_1',
      },
    ];

    const history = buildPortfolioCostHistory(trades, 420000);
    expect(history).toEqual([
      { date: '2025-05-01', label: '01.05', value: 600000 },
      { date: '2025-05-10', label: '10.05', value: 300000 },
      { date: 'current', label: 'Güncel', value: 420000, isCurrentValue: true },
    ]);
  });
});
