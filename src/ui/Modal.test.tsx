import { useCallback, useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Input } from './Input';
import { Modal } from './Modal';

function ModalHarness() {
  const [open, setOpen] = useState(false);
  const handleClose = useCallback(() => setOpen(false), []);

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Modalı Aç
      </button>
      <Modal open={open} onClose={handleClose} title="Yeni Kayıt">
        <p>Modal içeriği</p>
        <input aria-label="Not" />
      </Modal>
    </div>
  );
}

describe('Modal', () => {
  it('does not render when closed and exposes dialog accessibility attributes when open', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Modal open={false} onClose={onClose} title="Detay">
        <p>İçerik</p>
      </Modal>,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    rerender(
      <Modal open onClose={onClose} title="Detay">
        <p>İçerik</p>
      </Modal>,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleName('Detay');
  });

  it('closes on Escape key press', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Detay">
        <p>İçerik</p>
      </Modal>,
    );

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes when clicking backdrop but not when clicking inside dialog', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Detay">
        <p>İçerik</p>
      </Modal>,
    );

    await user.click(screen.getByText('İçerik'));
    expect(onClose).not.toHaveBeenCalled();

    const backdrop = document.querySelector('.ck-modal-backdrop');
    expect(backdrop).not.toBeNull();
    if (backdrop) {
      await user.click(backdrop);
    }
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes via aria-label="Kapat" button', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Detay">
        <p>İçerik</p>
      </Modal>,
    );

    await user.click(screen.getByRole('button', { name: 'Kapat' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('restores focus to the triggering element after closing', async () => {
    const user = userEvent.setup();
    render(<ModalHarness />);

    const trigger = screen.getByRole('button', { name: 'Modalı Aç' });
    await user.click(trigger);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(trigger).not.toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('keeps focus on controlled Input while typing when onClose is inline', async () => {
    const user = userEvent.setup();

    function InlineCloseModal() {
      const [open, setOpen] = useState(true);
      const [text, setText] = useState('');
      return (
        <Modal open={open} onClose={() => setOpen(false)} title="Hızlı İşlem">
          <Input
            label="Açıklama"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Modal>
      );
    }

    render(<InlineCloseModal />);

    const input = screen.getByLabelText('Açıklama');
    await user.click(input);
    await user.type(input, 'Market');

    expect(input).toHaveValue('Market');
    expect(input).toHaveFocus();
  });
});
