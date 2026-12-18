import type { ReactNode } from 'react';
import { Card } from './Card';

export type StatTone = 'neutral' | 'success' | 'danger' | 'warning' | 'brand';

export interface StatCardProps {
  title: string;
  value: string;
  subtitle?: string;
  tone?: StatTone;
  icon?: ReactNode;
  privateValue?: boolean;
  className?: string;
}

export function StatCard({
  title,
  value,
  subtitle,
  tone = 'neutral',
  icon,
  privateValue = false,
  className,
}: StatCardProps) {
  const valueClasses = [
    'ck-stat-card__value',
    'num',
    tone !== 'neutral' ? `ck-stat-card__value--${tone}` : '',
    privateValue ? 'privacy-blur' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Card compact className={['ck-stat-card', className ?? ''].filter(Boolean).join(' ')}>
      <div className="ck-stat-card__top">
        <span className="ck-stat-card__title">{title}</span>
        {icon !== undefined && (
          <span className={`ck-stat-card__icon ck-stat-card__icon--${tone}`} aria-hidden="true">
            {icon}
          </span>
        )}
      </div>
      <div className={valueClasses}>{value}</div>
      {subtitle !== undefined && <div className="ck-stat-card__subtitle">{subtitle}</div>}
    </Card>
  );
}
