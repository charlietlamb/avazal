import { type RefObject, useCallback, useLayoutEffect, useRef } from "react";

const NEAR_BOTTOM_PX = 48;

interface Anchor {
  readonly element: Element;
  readonly top: number;
}

const distanceFromBottom = (scroller: HTMLElement) =>
  scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;

const pin = (scroller: HTMLElement) => {
  scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight;
};

const firstVisibleRow = (scroller: HTMLElement, content: HTMLElement) => {
  const rows = content.children;
  const edge = scroller.getBoundingClientRect().top;
  let low = 0;
  let high = rows.length - 1;
  let found: Element | null = null;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const row = rows.item(middle);
    if (row === null) {
      break;
    }
    if (row.getBoundingClientRect().bottom > edge) {
      found = row;
      high = middle - 1;
    } else {
      low = middle + 1;
    }
  }
  return found;
};

const anchorOf = (scroller: HTMLElement, content: HTMLElement) => {
  const element = firstVisibleRow(scroller, content);
  return element === null
    ? null
    : { element, top: element.getBoundingClientRect().top };
};

export function useStickToBottom({
  content,
  onBottomChange,
  resetKey,
  scroller,
}: {
  readonly content: RefObject<HTMLElement | null>;
  readonly onBottomChange?: (atBottom: boolean) => void;
  readonly resetKey: string;
  readonly scroller: RefObject<HTMLElement | null>;
}) {
  const stuck = useRef(true);
  const anchor = useRef<Anchor | null>(null);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (element === null) {
      return;
    }
    stuck.current = true;
    anchor.current = null;
    pin(element);
    onBottomChange?.(true);
  }, [onBottomChange, resetKey, scroller]);

  useLayoutEffect(() => {
    const element = scroller.current;
    const inner = content.current;
    if (element === null || inner === null) {
      return;
    }
    const observer = new ResizeObserver(() => {
      if (stuck.current) {
        pin(element);
        return;
      }
      const held = anchor.current;
      if (held?.element.isConnected) {
        const drift = held.element.getBoundingClientRect().top - held.top;
        if (drift !== 0) {
          element.scrollTop += drift;
        }
      }
      anchor.current = anchorOf(element, inner);
    });
    observer.observe(element);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [content, scroller]);

  const onScroll = useCallback(() => {
    const element = scroller.current;
    const inner = content.current;
    if (element === null || inner === null) {
      return;
    }
    const atBottom = distanceFromBottom(element) <= NEAR_BOTTOM_PX;
    anchor.current = atBottom ? null : anchorOf(element, inner);
    if (atBottom !== stuck.current) {
      stuck.current = atBottom;
      onBottomChange?.(atBottom);
    }
  }, [content, onBottomChange, scroller]);

  return { onScroll };
}
