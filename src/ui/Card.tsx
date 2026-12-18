import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  title?: string;
  action?: ReactNode;
  compact?: boolean;
  children: ReactNode;
}

export function Card({
  title,
  action,
  compact = false,
  className,
  children,
  ...rest
}: CardProps) {
  const classes = ['ck-card', compact ? 'ck-card--compact' : '', className ?? '']
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} {...rest}>
      {(title !== undefined || action !== undefined) && (
        <div className="ck-card__header">
          {title !== undefined && <h2 className="ck-card__title">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </div>
  );
}
