import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

/**
 * Keep keyboard focus inside an open dialog: Tab and Shift+Tab cycle through
 * its controls, Escape closes it, and focus goes back to where it was when
 * the dialog closes. Focus stays put if closing already moved it (for example
 * to the editor after inserting something).
 */
export function useDialogFocus(
  container: RefObject<HTMLElement | null>,
  onClose: () => void,
  active = true,
): void {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (!active) return;
    const root = container.current;
    if (!root) return;
    const previous =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    function controls(): HTMLElement[] {
      return Array.from(
        root!.querySelectorAll<HTMLElement>(FOCUSABLE),
      ).filter((element) => element.getClientRects().length > 0);
    }

    if (!root.contains(document.activeElement)) {
      controls()[0]?.focus();
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = controls();
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      if (event.shiftKey) {
        if (current === first || !root!.contains(current)) {
          event.preventDefault();
          last.focus();
        }
      } else if (current === last || !root!.contains(current)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (previous && document.contains(previous) && document.activeElement === document.body) {
        previous.focus();
      }
    };
  }, [active, container]);
}
