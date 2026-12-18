import { useId } from 'react';
import type { InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
}

export function Input({
  label,
  error,
  hint,
  id,
  className,
  'aria-describedby': describedByProp,
  ...rest
}: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = hint && !error ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;

  const describedBy = [describedByProp, hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="ck-field">
      <label className="ck-field__label" htmlFor={inputId}>
        {label}
      </label>
      <input
        id={inputId}
        className={['ck-field__control', className ?? ''].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
      />
      {hint && !error && (
        <span id={hintId} className="ck-field__hint">
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} className="ck-field__error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
