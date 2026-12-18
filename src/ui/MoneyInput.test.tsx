import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Money } from '../core/types';
import { MoneyInput } from './MoneyInput';

function ControlledMoneyInput({
  initialValue = null,
  onChangeSpy,
  error,
}: {
  initialValue?: Money | null;
  onChangeSpy?: (value: Money | null) => void;
  error?: string;
}) {
  const [value, setValue] = useState<Money | null>(initialValue);
  return (
    <MoneyInput
      label="Tutar"
      value={value}
      error={error}
      onChange={(next) => {
        setValue(next);
        onChangeSpy?.(next);
      }}
    />
  );
}

describe('MoneyInput', () => {
  it('parses "1.500" as 150000 kurus and formats to "1.500,00" on blur', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ControlledMoneyInput onChangeSpy={onChange} />);

    const input = screen.getByLabelText('Tutar');
    await user.type(input, '1.500');
    expect(onChange).toHaveBeenLastCalledWith(150000);

    await user.tab();
    expect(input).toHaveValue('1.500,00');
  });

  it('parses "12,50" as 1250 kurus and formats to "12,50" on blur', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ControlledMoneyInput onChangeSpy={onChange} />);

    const input = screen.getByLabelText('Tutar');
    await user.type(input, '12,50');
    expect(onChange).toHaveBeenLastCalledWith(1250);

    await user.tab();
    expect(input).toHaveValue('12,50');
  });

  it('parses "12.50" as 1250 kurus and formats to "12,50" on blur', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ControlledMoneyInput onChangeSpy={onChange} />);

    const input = screen.getByLabelText('Tutar');
    await user.type(input, '12.50');
    expect(onChange).toHaveBeenLastCalledWith(1250);

    await user.tab();
    expect(input).toHaveValue('12,50');
  });

  it('returns null for invalid input "abc"', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ControlledMoneyInput onChangeSpy={onChange} />);

    const input = screen.getByLabelText('Tutar');
    await user.type(input, 'abc');
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('returns null when cleared', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ControlledMoneyInput initialValue={150000} onChangeSpy={onChange} />);

    const input = screen.getByLabelText('Tutar');
    expect(input).toHaveValue('1.500,00');

    await user.clear(input);
    expect(onChange).toHaveBeenLastCalledWith(null);
    await user.tab();
    expect(input).toHaveValue('');
  });

  it('sets aria-invalid and links error message via aria-describedby', () => {
    render(<ControlledMoneyInput error="Geçersiz tutar" />);

    const input = screen.getByLabelText('Tutar');
    const alert = screen.getByRole('alert');

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(alert).toHaveTextContent('Geçersiz tutar');
    expect(alert.id).toBeTruthy();
    expect(input).toHaveAttribute('aria-describedby', alert.id);
  });
});
