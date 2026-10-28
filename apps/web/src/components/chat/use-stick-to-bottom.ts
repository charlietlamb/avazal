import { observeResize } from "@avazal/ui/lib/observe-resize";
import { useQueryClient } from "@tanstack/react-query";
import { type RefObject, useCallback, useLayoutEffect, useRef } from "react";

const NEAR_BOTTOM_PX = 48;
const NEAR_TOP_PX = 1200;
const MARKERS = "[data-history-edge], [data-day-divider], [data-new-line]";

interface ReadingPosition {
  readonly bottom: boolean;
  readonly message: string | null;
  readonly offset: number;
  readonly scrollTop: number;
}

interface Anchor {
  readonly element: Element;
  readonly top: number;
}

const distanceFromBottom = (scroller: HTMLElement) =>
  scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;

const reachTop = (scroller: HTMLElement, onNearTop?: () => void) => {
  if (scroller.scrollTop < NEAR_TOP_PX) {
    onNearTop?.();
  }
};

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

const stableRow = (row: Element) => {
  let candidate: Element | null = row;
  while (candidate?.matches(MARKERS)) {
    candidate = candidate.nextElementSibling;
  }
  return candidate ?? row;
};

const anchorOf = (scroller: HTMLElement, content: HTMLElement) => {
  const row = firstVisibleRow(scroller, content);
  const element = row === null ? null : stableRow(row);
  return element === null
    ? null
    : { element, top: element.getBoundingClientRect().top };
};

export function useStickToBottom({
  content,
  loading = false,
  onBottomChange,
  onNearTop,
  resetKey,
  scroller,
  targetMessage,
}: {
  readonly content: RefObject<HTMLElement | null>;
  readonly loading?: boolean;
  readonly targetMessage?: string;
  readonly onBottomChange?: (atBottom: boolean) => void;
  readonly onNearTop?: () => void;
  readonly resetKey: string;
  readonly scroller: RefObject<HTMLElement | null>;
}) {
  const queryClient = useQueryClient();
  const stuck = useRef(true);
  const anchor = useRef<Anchor | null>(null);
  const nearTop = useRef(onNearTop);
  useLayoutEffect(() => {
    nearTop.current = onNearTop;
  });

  useLayoutEffect(() => {
    const element = scroller.current;
    const inner = content.current;
    if (loading || element === null || inner === null) {
      return;
    }
    const saved = queryClient.getQueryData<ReadingPosition>([
      "chat-reading",
      resetKey,
    ]);
    const target = targetMessage
      ? inner.querySelector<HTMLElement>(
          `[data-message="${CSS.escape(targetMessage)}"]`
        )
      : null;
    stuck.current = target ? false : (saved?.bottom ?? true);
    if (target) {
      target.scrollIntoView({ block: "center" });
      target.setAttribute("data-linked-message", "");
    } else if (stuck.current) {
      pin(element);
    } else if (saved) {
      const row =
        saved.message === null
          ? null
          : inner.querySelector(
              `[data-message="${CSS.escape(saved.message)}"]`
            );
      element.scrollTop = saved.scrollTop;
      if (row) {
        element.scrollTop +=
          row.getBoundingClientRect().top -
          element.getBoundingClientRect().top -
          saved.offset;
      }
    }
    anchor.current = anchorOf(element, inner);
    onBottomChange?.(stuck.current);
    return () => target?.removeAttribute("data-linked-message");
  }, [
    content,
    loading,
    onBottomChange,
    queryClient,
    resetKey,
    scroller,
    targetMessage,
  ]);

  useLayoutEffect(() => {
    const element = scroller.current;
    const inner = content.current;
    if (loading || element === null || inner === null) {
      return;
    }
    return observeResize([element, inner], () => {
      if (stuck.current) {
        pin(element);
        reachTop(element, nearTop.current);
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
      reachTop(element, nearTop.current);
    });
  }, [content, loading, scroller]);

  const onScroll = useCallback(() => {
    const element = scroller.current;
    const inner = content.current;
    if (loading || element === null || inner === null) {
      return;
    }
    const atBottom = distanceFromBottom(element) <= NEAR_BOTTOM_PX;
    anchor.current = atBottom ? null : anchorOf(element, inner);
    if (atBottom !== stuck.current) {
      stuck.current = atBottom;
      onBottomChange?.(atBottom);
    }
    const first = firstVisibleRow(element, inner);
    const row = first === null ? null : stableRow(first);
    queryClient.setQueryData<ReadingPosition>(["chat-reading", resetKey], {
      bottom: atBottom,
      message: row?.getAttribute("data-message") ?? null,
      offset:
        (row?.getBoundingClientRect().top ?? 0) -
        element.getBoundingClientRect().top,
      scrollTop: element.scrollTop,
    });
    reachTop(element, nearTop.current);
  }, [content, loading, onBottomChange, queryClient, resetKey, scroller]);

  return { onScroll };
}
