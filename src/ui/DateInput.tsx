import { useId } from 'react';
import type { InputHTMLAttributes } from 'react';

export interface DateInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  error?: string;
  hint?: string;
}

export function DateInput({
  label,
  error,
  hint,
  id,
  className,
  'aria-describedby': describedByProp,
  ...rest
}: DateInputProps) {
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
        type="date"
        className={['ck-field__control', 'num', className ?? ''].filter(Boolean).join(' ')}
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
