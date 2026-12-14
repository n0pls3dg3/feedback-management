import { useEffect } from 'react';

export default function useDialogFocus(ref, open, onClose) {
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const dialog = ref.current;
    const selector = 'button:not(:disabled), input:not(:disabled), select, textarea, [tabindex="0"]';
    dialog?.querySelector(selector)?.focus();
    const handleKey = (event) => {
      if (event.key === 'Escape' && onClose) onClose();
      if (event.key !== 'Tab') return;
      const controls = Array.from(dialog?.querySelectorAll(selector) || []).filter((element) => element.getClientRects().length > 0);
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', handleKey);
    return () => { document.removeEventListener('keydown', handleKey); previous?.focus(); };
  }, [open, ref, onClose]);
}
