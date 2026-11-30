import { useCallback, useRef, useState } from "react";

export function useRowMenu() {
  const returnFocus = useRef<HTMLElement | null>(null);
  const [state, setState] = useState<{
    readonly open: boolean;
    readonly point?: { readonly x: number; readonly y: number };
  }>({ open: false });
  const ref = useCallback((button: HTMLButtonElement | null) => {
    const row = button?.closest("tr");
    if (!(button && row)) {
      return;
    }
    const show = (event: MouseEvent) => {
      const target = event.target;
      if (
        event.defaultPrevented ||
        (target instanceof Element &&
          target.closest(
            'input, textarea, [contenteditable="true"], [role="menu"]'
          ))
      ) {
        return;
      }
      event.preventDefault();
      returnFocus.current = row.querySelector<HTMLElement>("button[data-cell]");
      setState({ open: true, point: { x: event.clientX, y: event.clientY } });
    };
    row.addEventListener("contextmenu", show);
    return () => row.removeEventListener("contextmenu", show);
  }, []);
  const point = state.point;
  return {
    open: state.open,
    onOpenChange: (open: boolean) => {
      if (open) {
        returnFocus.current = null;
      }
      setState((previous) => (open ? { open } : { ...previous, open }));
    },
    triggerRef: ref,
    finalFocus: (interaction: string) => {
      if (returnFocus.current === null) {
        return true;
      }
      if (interaction === "keyboard") {
        returnFocus.current.focus({ preventScroll: true });
      }
      return false;
    },
    anchor:
      point === undefined
        ? undefined
        : { getBoundingClientRect: () => new DOMRect(point.x, point.y, 0, 0) },
  };
}
