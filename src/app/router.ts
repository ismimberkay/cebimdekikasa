import { useCallback, useEffect, useState } from 'react';

export type RouteId =
  | 'dashboard'
  | 'transactions'
  | 'accounts'
  | 'budgets'
  | 'recurring'
  | 'savings'
  | 'analysis'
  | 'calendar'
  | 'settings'
  | 'guide';

export const VALID_ROUTES: readonly RouteId[] = [
  'dashboard',
  'transactions',
  'accounts',
  'budgets',
  'recurring',
  'savings',
  'analysis',
  'calendar',
  'settings',
  'guide',
];

const ROUTE_SET: ReadonlySet<string> = new Set(VALID_ROUTES);

export function parseHashRoute(hash: string): RouteId {
  const cleaned = hash.replace(/^#\/?/, '').split(/[?#]/)[0]?.trim().toLowerCase() ?? '';
  if (ROUTE_SET.has(cleaned)) {
    return cleaned as RouteId;
  }
  return 'dashboard';
}

export function useHashRouter(): { route: RouteId; navigate: (next: RouteId) => void } {
  const [route, setRoute] = useState<RouteId>(() =>
    typeof window !== 'undefined' ? parseHashRoute(window.location.hash) : 'dashboard',
  );

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  const navigate = useCallback((next: RouteId) => {
    setRoute(next);
    const targetHash = `#/${next}`;
    if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
  }, []);

  return { route, navigate };
}
