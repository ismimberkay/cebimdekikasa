import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProgressBar } from './ProgressBar';

describe('ProgressBar', () => {
  it('renders ok state with percentage and text label', () => {
    render(<ProgressBar label="Market" value={240000} max={400000} />);

    expect(screen.getByText('Market')).toBeInTheDocument();
    expect(screen.getByText('%60 · Normal')).toBeInTheDocument();

    const bar = screen.getByRole('progressbar', { name: 'Market' });
    expect(bar).toHaveAttribute('aria-valuenow', '240000');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '400000');
    expect(bar).toHaveAttribute('aria-valuetext', '%60 (Normal)');
  });

  it('renders warning state with text label at 80-99%', () => {
    render(<ProgressBar label="Faturalar" value={170000} max={200000} />);

    expect(screen.getByText('%85 · Dikkat')).toBeInTheDocument();
    const bar = screen.getByRole('progressbar', { name: 'Faturalar' });
    expect(bar).toHaveAttribute('aria-valuetext', '%85 (Dikkat)');
  });

  it('renders exceeded state with text label and clamps bar width to 100%', () => {
    const { container } = render(
      <ProgressBar label="Dışarıda Yemek" value={230000} max={200000} />,
    );

    expect(screen.getByText('%115 · Aşıldı')).toBeInTheDocument();
    const bar = screen.getByRole('progressbar', { name: 'Dışarıda Yemek' });
    expect(bar).toHaveAttribute('aria-valuetext', '%115 (Aşıldı)');

    const fill = container.querySelector('.ck-progress__fill');
    expect(fill).toHaveStyle({ width: '100%' });
  });

  it('handles max=0 safely as 0%', () => {
    render(<ProgressBar label="Boş Bütçe" value={0} max={0} />);

    expect(screen.getByText('%0 · Normal')).toBeInTheDocument();
    const bar = screen.getByRole('progressbar', { name: 'Boş Bütçe' });
    expect(bar).toHaveAttribute('aria-valuetext', '%0 (Normal)');
  });
});
