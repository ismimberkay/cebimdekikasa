import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DateInput } from './DateInput';
import { Input } from './Input';
import { Select } from './Select';

describe('Input', () => {
  it('associates label with input control', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Input label="Açıklama" onChange={onChange} />);

    const input = screen.getByLabelText('Açıklama');
    await user.type(input, 'Market');
    expect(input).toHaveValue('Market');
    expect(onChange).toHaveBeenCalled();
  });

  it('sets aria-invalid and aria-describedby when error is provided', () => {
    render(<Input label="Açıklama" error="Açıklama zorunludur" />);

    const input = screen.getByLabelText('Açıklama');
    const errorEl = screen.getByRole('alert');

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(errorEl).toHaveTextContent('Açıklama zorunludur');
    expect(input).toHaveAttribute('aria-describedby', errorEl.id);
  });

  it('links hint via aria-describedby when there is no error', () => {
    render(<Input label="Açıklama" hint="Kısa bir not ekleyin" />);

    const input = screen.getByLabelText('Açıklama');
    const hintEl = screen.getByText('Kısa bir not ekleyin');

    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).toHaveAttribute('aria-describedby', hintEl.id);
  });

  it('references only error id in aria-describedby when both hint and error are provided', () => {
    render(
      <Input
        label="Açıklama"
        hint="Kısa bir not ekleyin"
        error="Açıklama zorunludur"
      />,
    );

    const input = screen.getByLabelText('Açıklama');
    const errorEl = screen.getByRole('alert');

    expect(screen.queryByText('Kısa bir not ekleyin')).not.toBeInTheDocument();
    expect(input).toHaveAttribute('aria-describedby', errorEl.id);
  });
});

describe('Select', () => {
  const options = [
    { value: 'market', label: 'Market' },
    { value: 'faturalar', label: 'Faturalar' },
  ];

  it('associates label with select control and handles selection', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Select
        label="Kategori"
        options={options}
        placeholder="Seçiniz"
        defaultValue=""
        onChange={onChange}
      />,
    );

    const select = screen.getByLabelText('Kategori');
    await user.selectOptions(select, 'faturalar');

    expect(select).toHaveValue('faturalar');
    expect(onChange).toHaveBeenCalled();
  });

  it('sets aria-invalid and aria-describedby when error is provided', () => {
    render(<Select label="Kategori" options={options} error="Kategori seçin" />);

    const select = screen.getByLabelText('Kategori');
    const errorEl = screen.getByRole('alert');

    expect(select).toHaveAttribute('aria-invalid', 'true');
    expect(errorEl).toHaveTextContent('Kategori seçin');
    expect(select).toHaveAttribute('aria-describedby', errorEl.id);
  });
});

describe('DateInput', () => {
  it('associates label with date input and forwards min and max props', () => {
    render(
      <DateInput
        label="İşlem Tarihi"
        min="2026-01-01"
        max="2026-12-31"
        defaultValue="2026-04-15"
      />,
    );

    const input = screen.getByLabelText('İşlem Tarihi');
    expect(input).toHaveAttribute('type', 'date');
    expect(input).toHaveAttribute('min', '2026-01-01');
    expect(input).toHaveAttribute('max', '2026-12-31');
    expect(input).toHaveValue('2026-04-15');
  });

  it('sets aria-invalid and aria-describedby when error is provided', () => {
    render(<DateInput label="İşlem Tarihi" error="Tarih aralığı dışında" />);

    const input = screen.getByLabelText('İşlem Tarihi');
    const errorEl = screen.getByRole('alert');

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(errorEl).toHaveTextContent('Tarih aralığı dışında');
    expect(input).toHaveAttribute('aria-describedby', errorEl.id);
  });
});
