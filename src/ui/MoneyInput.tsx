import { useEffect, useId, useState } from 'react';
import type { FocusEvent } from 'react';
import { maskMoneyTyping } from '../core/formatMasks';
import { fromKurus, parseTRAmount, toKurus } from '../core/money';
import type { Money } from '../core/types';

const trNumberFormatter = new Intl.NumberFormat('tr-TR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatKurusForInput(kurus: Money | null): string {
  if (kurus === null || !Number.isFinite(kurus)) {
    return '';
  }
  return trNumberFormatter.format(fromKurus(kurus));
}

export interface MoneyInputProps {
  label: string;
  value: Money | null;
  onChange: (kurus: Money | null) => void;
  error?: string;
  hint?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  allowNegative?: boolean;
  name?: string;
  id?: string;
  className?: string;
  onBlur?: (event: FocusEvent<HTMLInputElement>) => void;
}

export function MoneyInput({
  label,
  value,
  onChange,
  error,
  hint,
  placeholder = '0,00',
  disabled = false,
  required = false,
  allowNegative = false,
  name,
  id,
  className,
  onBlur,
}: MoneyInputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = hint && !error ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  const [focused, setFocused] = useState(false);
  const [text, setText] = useState(() => formatKurusForInput(value));

  useEffect(() => {
    if (!focused) {
      setText(formatKurusForInput(value));
    }
  }, [value, focused]);

  const handleChange = (raw: string) => {
    let masked: string;
    if (allowNegative && raw.trimStart().startsWith('-')) {
      masked = `-${maskMoneyTyping(raw.trimStart().slice(1))}`;
    } else {
      masked = maskMoneyTyping(raw);
    }
    setText(masked);
    if (masked.trim() === '' || masked === '-') {
      onChange(null);
      return;
    }
    const parsed = parseTRAmount(masked);
    if (Number.isFinite(parsed)) {
      onChange(toKurus(parsed));
    } else {
      onChange(null);
    }
  };

  const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
    setFocused(false);
    if (text.trim() === '') {
      setText('');
      onChange(null);
    } else {
      const parsed = parseTRAmount(text);
      if (Number.isFinite(parsed)) {
        const kurus = toKurus(parsed);
        onChange(kurus);
        setText(formatKurusForInput(kurus));
      }
    }
    onBlur?.(event);
  };

  return (
    <div className="ck-field">
      <label className="ck-field__label" htmlFor={inputId}>
        {label}
      </label>
      <div className="ck-field__control-wrap">
        <input
          id={inputId}
          name={name}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          value={text}
          className={['ck-field__control', 'ck-field__control--money', 'num', className ?? '']
            .filter(Boolean)
            .join(' ')}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onFocus={() => setFocused(true)}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={handleBlur}
        />
        <span className="ck-field__suffix" aria-hidden="true">
          ₺
        </span>
      </div>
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
