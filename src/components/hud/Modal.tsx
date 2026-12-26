import { useEffect, useRef, type ComponentProps, type KeyboardEvent, type MouseEvent, type RefObject } from "react";

type ModalProps = Omit<ComponentProps<"dialog">, "ref" | "open" | "onClick" | "onPointerDown"> & { ref: RefObject<HTMLDialogElement | null>; open: boolean };

/** A native dialog that keeps Tab inside and closes on a click beside it. */
export function Modal({ ref, open, onKeyDown, children, ...props }: ModalProps) {
  const pressedOutside = useRef(false);
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    else if (!open && dialog?.open) dialog.close();
  }, [ref, open]);

  function keepFocusInside(event: KeyboardEvent<HTMLDialogElement>) {
    onKeyDown?.(event);
    if (event.key !== "Tab") return;
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex="0"]')).filter((item) => item.getClientRects().length > 0);
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }
  function isOutside({ target, currentTarget, clientX, clientY }: MouseEvent<HTMLDialogElement>) {
    const { left, right, top, bottom } = currentTarget.getBoundingClientRect();
    return target === currentTarget && (clientX < left || clientX > right || clientY < top || clientY > bottom);
  }

  return <dialog ref={ref} {...props} onKeyDown={keepFocusInside}
    // Marking text and letting go beside the dialog is no click beside it.
    onPointerDown={(event) => { pressedOutside.current = isOutside(event); }}
    onClick={(event) => { if (pressedOutside.current && isOutside(event)) event.currentTarget.close(); }}>{children}</dialog>;
}
