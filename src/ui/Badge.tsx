import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'brand' | 'success' | 'danger' | 'warning';

export interface BadgeProps {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', className, children }: BadgeProps) {
  return (
    <span className={['ck-badge', `ck-badge--${tone}`, className ?? ''].filter(Boolean).join(' ')}>
      {children}
    </span>
  );
}
