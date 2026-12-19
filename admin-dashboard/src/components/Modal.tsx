import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  wide?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Native <dialog> modal adhering to modern-web-guidance:
 * - No manual role="dialog" / aria-modal / focus trap (native showModal handles it)
 * - Resets returnValue on close
 * - Main heading inside dialog uses <h1>
 */
export function Modal({ open, onClose, title, subtitle, wide = false, children, footer }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };

    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      data-size={wide ? 'wide' : undefined}
      onClick={(e) => {
        if (e.target === ref.current) {
          ref.current?.close();
        }
      }}
    >
      <div className="flex items-start justify-between gap-4 border-b border-[#D9DEE2] bg-[#FAF9F5] px-5 py-4">
        <div>
          <h1 id={titleId} className="text-base font-semibold text-[#171C22]">
            {title}
          </h1>
          {subtitle && <p className="mt-0.5 text-xs text-[#4C5661]">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={() => ref.current?.close()}
          aria-label="Close dialog"
          className="cursor-pointer rounded-[4px] border border-transparent p-1.5 text-[#4C5661] hover:border-[#D9DEE2] hover:bg-white hover:text-[#171C22]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="max-h-[70vh] overflow-y-auto px-5 py-4">{children}</div>
      {footer && (
        <div className="no-print flex flex-wrap items-center justify-end gap-2 border-t border-[#D9DEE2] bg-[#FAF9F5] px-5 py-3">
          {footer}
        </div>
      )}
    </dialog>
  );
}
