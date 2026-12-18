import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { AppShell } from './AppShell';
import type { NavItem } from './AppShell';

const MOCK_NAV: ReadonlyArray<NavItem> = [
  { id: 'dashboard', label: 'Özet', icon: <span>D</span> },
  { id: 'transactions', label: 'İşlemler', icon: <span>T</span> },
  { id: 'cards', label: 'Kartlar', icon: <span>C</span> },
  { id: 'savings', label: 'Birikim', icon: <span>S</span> },
];

afterEach(() => {
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.privacy;
});

describe('AppShell', () => {
  it('calls onSelectNav and marks active navigation item with aria-current="page"', async () => {
    const user = userEvent.setup();
    const onSelectNav = vi.fn();
    render(
      <AppShell
        navItems={MOCK_NAV}
        activeNavId="dashboard"
        onSelectNav={onSelectNav}
        onQuickAdd={vi.fn()}
        theme="light"
        onToggleTheme={vi.fn()}
        privacy={false}
        onTogglePrivacy={vi.fn()}
      >
        <div>İçerik</div>
      </AppShell>,
    );

    const sidebarNav = screen.getByRole('navigation', { name: 'Ana gezinme' });
    expect(within(sidebarNav).getByRole('button', { name: 'Özet' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await user.click(within(sidebarNav).getByRole('button', { name: 'Kartlar' }));
    expect(onSelectNav).toHaveBeenCalledWith('cards');
  });

  it('triggers onQuickAdd from sidebar and mobile bottomnav buttons', async () => {
    const user = userEvent.setup();
    const onQuickAdd = vi.fn();
    render(
      <AppShell
        navItems={MOCK_NAV}
        activeNavId="dashboard"
        onSelectNav={vi.fn()}
        onQuickAdd={onQuickAdd}
        theme="light"
        onToggleTheme={vi.fn()}
        privacy={false}
        onTogglePrivacy={vi.fn()}
      >
        <div>İçerik</div>
      </AppShell>,
    );

    await user.click(screen.getByRole('button', { name: 'İşlem Ekle' }));
    await user.click(screen.getByRole('button', { name: 'Hızlı işlem ekle' }));
    expect(onQuickAdd).toHaveBeenCalledTimes(2);
  });
});

describe('App integration', () => {
  it('preserves data-privacy when toggling data-theme (Y12)', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.dataset.privacy).toBe('false');

    const privacyButtons = screen.getAllByRole('button', { name: 'Gizlilik modunu aç' });
    const firstPrivacyBtn = privacyButtons[0];
    expect(firstPrivacyBtn).toBeDefined();
    if (firstPrivacyBtn) {
      await user.click(firstPrivacyBtn);
    }
    expect(document.documentElement.dataset.privacy).toBe('true');

    const darkButtons = screen.getAllByRole('button', { name: 'Koyu temaya geç' });
    const firstDarkBtn = darkButtons[0];
    expect(firstDarkBtn).toBeDefined();
    if (firstDarkBtn) {
      await user.click(firstDarkBtn);
    }
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.privacy).toBe('true');

    const lightButtons = screen.getAllByRole('button', { name: 'Açık temaya geç' });
    const firstLightBtn = lightButtons[0];
    expect(firstLightBtn).toBeDefined();
    if (firstLightBtn) {
      await user.click(firstLightBtn);
    }
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.dataset.privacy).toBe('true');
  });

  it('updates active navigation item and opens quick add modal on + Ekle action', async () => {
    const user = userEvent.setup();
    render(<App />);

    const sidebarNav = screen.getByRole('navigation', { name: 'Ana gezinme' });
    const transactionsBtn = within(sidebarNav).getByRole('button', { name: 'İşlemler' });
    await user.click(transactionsBtn);
    expect(transactionsBtn).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('button', { name: 'Hızlı işlem ekle' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAccessibleName('Hızlı İşlem Ekle');
  });
});
