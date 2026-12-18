import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider, useToast } from './Toast';

function ToastTrigger({ onUndo }: { onUndo?: () => void }) {
  const { showToast } = useToast();
  return (
    <button
      type="button"
      onClick={() =>
        showToast({
          message: 'İşlem silindi.',
          tone: 'success',
          durationMs: 0,
          action: onUndo ? { label: 'Geri Al', onClick: onUndo } : undefined,
        })
      }
    >
      Bildirim Göster
    </button>
  );
}

describe('Toast', () => {
  it('displays toast message inside aria-live region when showToast is called', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ToastTrigger />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Bildirim Göster' }));

    const liveRegion = document.querySelector('[aria-live="polite"]');
    expect(liveRegion).not.toBeNull();
    const status = screen.getByRole('status');
    expect(liveRegion).toContainElement(status);
    expect(status).toHaveTextContent('İşlem silindi.');
  });

  it('executes action (Undo) callback and dismisses toast on click', async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    render(
      <ToastProvider>
        <ToastTrigger onUndo={onUndo} />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Bildirim Göster' }));
    const undoBtn = screen.getByRole('button', { name: 'Geri Al' });
    await user.click(undoBtn);

    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('İşlem silindi.')).not.toBeInTheDocument();
  });

  it('dismisses toast via close button', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ToastTrigger />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Bildirim Göster' }));
    expect(screen.getByText('İşlem silindi.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Bildirimi kapat' }));
    expect(screen.queryByText('İşlem silindi.')).not.toBeInTheDocument();
  });

  it('limits visible toasts to 3 and evicts the oldest', async () => {
    const user = userEvent.setup();
    function MultiTrigger() {
      const { showToast } = useToast();
      return (
        <div>
          {[1, 2, 3, 4].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => showToast({ message: `Bildirim ${n}`, durationMs: 0 })}
            >
              Tetikle {n}
            </button>
          ))}
        </div>
      );
    }

    render(
      <ToastProvider>
        <MultiTrigger />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Tetikle 1' }));
    await user.click(screen.getByRole('button', { name: 'Tetikle 2' }));
    await user.click(screen.getByRole('button', { name: 'Tetikle 3' }));
    await user.click(screen.getByRole('button', { name: 'Tetikle 4' }));

    expect(screen.queryByText('Bildirim 1')).not.toBeInTheDocument();
    expect(screen.getByText('Bildirim 2')).toBeInTheDocument();
    expect(screen.getByText('Bildirim 3')).toBeInTheDocument();
    expect(screen.getByText('Bildirim 4')).toBeInTheDocument();
    expect(screen.getAllByRole('status')).toHaveLength(3);
  });
});
