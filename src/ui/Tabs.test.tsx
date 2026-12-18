import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Tabs } from './Tabs';

const ITEMS = [
  { id: 'month', label: 'Bu Ay' },
  { id: 'quarter', label: '3 Ay', badge: 3 },
  { id: 'year', label: 'Yıllık' },
];

function TabsHarness() {
  const [activeId, setActiveId] = useState('month');
  return <Tabs items={ITEMS} activeId={activeId} onChange={setActiveId} />;
}

describe('Tabs', () => {
  it('renders tablist and tabs with accurate aria-selected attributes', () => {
    render(<TabsHarness />);

    expect(screen.getByRole('tablist')).toBeInTheDocument();
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(3);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[1]).toHaveAttribute('aria-selected', 'false');
    expect(tabs[2]).toHaveAttribute('aria-selected', 'false');
  });

  it('supports ArrowRight and ArrowLeft keyboard navigation with wrap-around', async () => {
    const user = userEvent.setup();
    render(<TabsHarness />);

    const monthTab = screen.getByRole('tab', { name: 'Bu Ay' });
    const quarterTab = screen.getByRole('tab', { name: /3 Ay/ });
    const yearTab = screen.getByRole('tab', { name: 'Yıllık' });

    monthTab.focus();
    expect(monthTab).toHaveFocus();

    await user.keyboard('{ArrowRight}');
    expect(quarterTab).toHaveFocus();
    expect(quarterTab).toHaveAttribute('aria-selected', 'true');
    expect(monthTab).toHaveAttribute('aria-selected', 'false');

    await user.keyboard('{ArrowRight}');
    expect(yearTab).toHaveFocus();
    expect(yearTab).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{ArrowRight}');
    expect(monthTab).toHaveFocus();
    expect(monthTab).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{ArrowLeft}');
    expect(yearTab).toHaveFocus();
    expect(yearTab).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{ArrowLeft}');
    expect(quarterTab).toHaveFocus();
    expect(quarterTab).toHaveAttribute('aria-selected', 'true');
  });
});
