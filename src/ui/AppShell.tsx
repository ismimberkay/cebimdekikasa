import type { ReactNode } from 'react';
import { Eye, EyeOff, Moon, Plus, Sun, Wallet } from 'lucide-react';
import { Badge } from './Badge';
import type { BadgeTone } from './Badge';
import { Button } from './Button';

export interface NavItem {
  id: string;
  label: string;
  icon: ReactNode;
  mobileVisible?: boolean;
}

export interface BackupBadgeInfo {
  label: string;
  tone: BadgeTone;
}

export interface AppShellProps {
  navItems: ReadonlyArray<NavItem>;
  activeNavId: string;
  onSelectNav: (id: string) => void;
  onQuickAdd: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  privacy: boolean;
  onTogglePrivacy: () => void;
  backupBadge?: BackupBadgeInfo;
  children: ReactNode;
}

export function AppShell({
  navItems,
  activeNavId,
  onSelectNav,
  onQuickAdd,
  theme,
  onToggleTheme,
  privacy,
  onTogglePrivacy,
  backupBadge,
  children,
}: AppShellProps) {
  const mobileItems = navItems.filter((item) => item.mobileVisible !== false).slice(0, 4);
  const mobileLeft = mobileItems.slice(0, 2);
  const mobileRight = mobileItems.slice(2, 4);

  const themeLabel = theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç';
  const privacyLabel = privacy ? 'Gizlilik modunu kapat' : 'Gizlilik modunu aç';

  return (
    <div className="ck-shell">
      <aside className="ck-sidebar" aria-label="Yan menü">
        <div className="ck-brand">
          <span className="ck-brand__mark" aria-hidden="true">
            <Wallet size={18} />
          </span>
          <span>Cebimdeki Kasa</span>
        </div>

        <Button variant="primary" size="md" fullWidth onClick={onQuickAdd}>
          <Plus size={16} aria-hidden="true" />
          <span>İşlem Ekle</span>
        </Button>

        <nav className="ck-sidebar__nav" aria-label="Ana gezinme">
          {navItems.map((item) => {
            const isActive = item.id === activeNavId;
            return (
              <button
                key={item.id}
                type="button"
                className="ck-sidebar__item"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectNav(item.id)}
              >
                <span aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="ck-sidebar__footer">
          {backupBadge && <Badge tone={backupBadge.tone}>{backupBadge.label}</Badge>}
          <div className="ck-sidebar__controls">
            <button
              type="button"
              className="ck-icon-btn"
              aria-label={themeLabel}
              aria-pressed={theme === 'dark'}
              onClick={onToggleTheme}
            >
              {theme === 'dark' ? (
                <Sun size={18} aria-hidden="true" />
              ) : (
                <Moon size={18} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className="ck-icon-btn"
              aria-label={privacyLabel}
              aria-pressed={privacy}
              onClick={onTogglePrivacy}
            >
              {privacy ? (
                <EyeOff size={18} aria-hidden="true" />
              ) : (
                <Eye size={18} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </aside>

      <header className="ck-topbar">
        <div className="ck-brand">
          <span className="ck-brand__mark" aria-hidden="true">
            <Wallet size={18} />
          </span>
          <span>Cebimdeki Kasa</span>
        </div>
        <div className="ck-topbar__actions">
          {backupBadge && <Badge tone={backupBadge.tone}>{backupBadge.label}</Badge>}
          <button
            type="button"
            className="ck-icon-btn"
            aria-label={privacyLabel}
            aria-pressed={privacy}
            onClick={onTogglePrivacy}
          >
            {privacy ? (
              <EyeOff size={18} aria-hidden="true" />
            ) : (
              <Eye size={18} aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            className="ck-icon-btn"
            aria-label={themeLabel}
            aria-pressed={theme === 'dark'}
            onClick={onToggleTheme}
          >
            {theme === 'dark' ? (
              <Sun size={18} aria-hidden="true" />
            ) : (
              <Moon size={18} aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      <main className="ck-shell__main">{children}</main>

      <nav className="ck-bottomnav" aria-label="Alt gezinme">
        {mobileLeft.map((item) => {
          const isActive = item.id === activeNavId;
          return (
            <button
              key={item.id}
              type="button"
              className="ck-bottomnav__item"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectNav(item.id)}
            >
              <span aria-hidden="true">{item.icon}</span>
              <span className="ck-bottomnav__label">{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          className="ck-bottomnav__add"
          aria-label="Hızlı işlem ekle"
          onClick={onQuickAdd}
        >
          <Plus size={22} aria-hidden="true" />
        </button>

        {mobileRight.map((item) => {
          const isActive = item.id === activeNavId;
          return (
            <button
              key={item.id}
              type="button"
              className="ck-bottomnav__item"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectNav(item.id)}
            >
              <span aria-hidden="true">{item.icon}</span>
              <span className="ck-bottomnav__label">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
