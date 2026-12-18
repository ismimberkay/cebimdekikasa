import type { ReactNode } from 'react';
import { Button } from './Button';

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
}

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: EmptyStateAction;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="ck-empty-state">
      {icon !== undefined && (
        <div className="ck-empty-state__icon" aria-hidden="true">
          {icon}
        </div>
      )}
      <h3 className="ck-empty-state__title">{title}</h3>
      <p className="ck-empty-state__description">{description}</p>
      {action !== undefined && (
        <Button variant="primary" size="md" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}
