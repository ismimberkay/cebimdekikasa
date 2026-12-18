import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Eye, EyeOff, Moon, MoreHorizontal, Plus, Sun, Wallet, X } from 'lucide-react';
import { Badge } from './Badge';
import type { BadgeTone } from './Badge';
import { Button } from './Button';

export interface NavItem {
  id: string;
  label: string;
  shortLabel?: string;
  ariaLabel?: string;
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
  const [moreOpen, setMoreOpen] = useState(false);

  const visibleCandidates = navItems.filter((item) => item.mobileVisible !== false);
  const hiddenCandidates = navItems.filter((item) => item.mobileVisible === false);
  const hasOverflow = hiddenCandidates.length > 0 || visibleCandidates.length > 4;

  const mobilePrimary = hasOverflow
    ? visibleCandidates.slice(0, 3)
    : visibleCandidates.slice(0, 4);
  const overflowItems = hasOverflow
    ? [...visibleCandidates.slice(3), ...hiddenCandidates]
    : [];

  const mobileLeft = mobilePrimary.slice(0, 2);
  const mobileRight = mobilePrimary.slice(2);
  const isOverflowActive = overflowItems.some((item) => item.id === activeNavId);

  useEffect(() => {
    if (!moreOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMoreOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreOpen]);

  const themeLabel = theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç';
  const privacyLabel = privacy ? 'Gizlilik modunu kapat' : 'Gizlilik modunu aç';

  const handleSelectFromMore = (id: string) => {
    setMoreOpen(false);
    onSelectNav(id);
  };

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
                data-tour={`nav-${item.id}`}
                aria-label={item.ariaLabel}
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
          <div className="ck-sidebar__controls" data-tour="privacy-theme">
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
          <div className="ck-beta-note ck-beta-note--sidebar" role="note" aria-label="Erken Sürüm Bilgilendirmesi">
            <span className="ck-beta-note__badge">Erken Sürüm (Beta)</span>
            <p className="ck-beta-note__text">
              Bu proje henüz geliştirme aşamasındadır; ilk denemelerden biri olduğu için kalite ve
              performans eksiklikleri olabilir.
            </p>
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
          <div className="ck-topbar__controls" data-tour="privacy-theme">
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
        </div>
      </header>

      <main className="ck-shell__main">
        {children}
        <footer className="ck-beta-note ck-beta-note--mobile" aria-label="Erken Sürüm Bilgilendirmesi">
          <span className="ck-beta-note__badge">Erken Sürüm (Beta)</span>
          <p className="ck-beta-note__text">
            Bu proje henüz geliştirme aşamasındadır; ilk denemelerden biri olduğu için kalite ve
            performans eksiklikleri olabilir.
          </p>
        </footer>
      </main>

      <nav className="ck-bottomnav" aria-label="Alt gezinme">
        {mobileLeft.map((item) => {
          const isActive = item.id === activeNavId;
          return (
            <button
              key={item.id}
              type="button"
              className="ck-bottomnav__item"
              data-tour={`nav-${item.id}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectNav(item.id)}
            >
              <span aria-hidden="true">{item.icon}</span>
              <span className="ck-bottomnav__label">{item.shortLabel ?? item.label}</span>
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
              data-tour={`nav-${item.id}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectNav(item.id)}
            >
              <span aria-hidden="true">{item.icon}</span>
              <span className="ck-bottomnav__label">{item.shortLabel ?? item.label}</span>
            </button>
          );
        })}

        {hasOverflow && (
          <button
            type="button"
            className="ck-bottomnav__item"
            aria-label="Daha Fazla"
            aria-expanded={moreOpen}
            aria-current={isOverflowActive ? 'page' : undefined}
            onClick={() => setMoreOpen((prev) => !prev)}
          >
            <MoreHorizontal size={18} aria-hidden="true" />
            <span className="ck-bottomnav__label">Daha Fazla</span>
          </button>
        )}
      </nav>

      {moreOpen && hasOverflow && (
        <div
          className="ck-sheet-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setMoreOpen(false);
            }
          }}
        >
          <div className="ck-sheet" role="dialog" aria-modal="true" aria-label="Diğer sayfalar">
            <div className="ck-sheet__header">
              <span className="ck-sheet__title">Diğer Sayfalar</span>
              <button
                type="button"
                className="ck-icon-btn"
                aria-label="Menüyü kapat"
                onClick={() => setMoreOpen(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="ck-sheet__grid">
              {overflowItems.map((item) => {
                const isActive = item.id === activeNavId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="ck-sheet__item"
                    data-tour={`nav-${item.id}`}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => handleSelectFromMore(item.id)}
                  >
                    <span className="ck-sheet__icon" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className="ck-sheet__label">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
