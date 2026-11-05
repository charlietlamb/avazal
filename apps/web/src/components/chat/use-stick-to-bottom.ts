import { observeResize } from "@avazal/ui/lib/observe-resize";
import { useQueryClient } from "@tanstack/react-query";
import {
  type RefObject,
  useCallback,
  useEffectEvent,
  useLayoutEffect,
  useRef,
} from "react";
import { chatKeys } from "@/chat/chat-keys";
import type { StreamVirtualizer } from "@/components/chat/use-stream-virtualizer";

const NEAR_BOTTOM_PX = 48;
const NEAR_TOP_PX = 1200;

interface Anchor {
  readonly key: string;
  readonly offset: number;
}

interface ReadingPosition {
  readonly anchor: Anchor | null;
  readonly bottom: boolean;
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

const anchorOf = (
  virtualizer: StreamVirtualizer,
  scroller: HTMLElement
): Anchor | null => {
  const row = virtualizer.getVirtualItemForOffset(scroller.scrollTop);
  return row === undefined
    ? null
    : { key: String(row.key), offset: scroller.scrollTop - row.start };
};

const restore = (
  virtualizer: StreamVirtualizer,
  scroller: HTMLElement,
  anchor: Anchor
) => {
  const row = virtualizer.measurementsCache.find(
    (item) => item.key === anchor.key
  );
  if (row !== undefined) {
    scroller.scrollTop = row.start + anchor.offset;
  }
};

export function useStickToBottom({
  content,
  loading = false,
  onBottomChange,
  onNearTop,
  resetKey,
  scroller,
  target,
  virtualizer,
}: {
  readonly content: RefObject<HTMLElement | null>;
  readonly loading?: boolean;
  readonly onBottomChange?: (atBottom: boolean) => void;
  readonly onNearTop?: () => void;
  readonly resetKey: string;
  readonly scroller: RefObject<HTMLElement | null>;
  readonly target: number | undefined;
  readonly virtualizer: StreamVirtualizer;
}) {
  const queryClient = useQueryClient();
  const stuck = useRef(true);
  const lastTop = useRef(0);
  const nearTop = useRef(onNearTop);
  useLayoutEffect(() => {
    nearTop.current = onNearTop;
  });

  const open = useEffectEvent((element: HTMLElement) => {
    const saved = queryClient.getQueryData<ReadingPosition>(
      chatKeys.readingPosition(resetKey)
    );
    stuck.current = target === undefined ? (saved?.bottom ?? true) : false;
    if (target !== undefined) {
      virtualizer.scrollToIndex(target, { align: "center" });
    } else if (stuck.current) {
      pin(element);
    } else if (saved?.anchor) {
      restore(virtualizer, element, saved.anchor);
    }
    onBottomChange?.(stuck.current);
  });

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!loading && element !== null) {
      open(element);
    }
  }, [loading, resetKey, scroller]);

  useLayoutEffect(() => {
    const element = scroller.current;
    const inner = content.current;
    if (loading || element === null || inner === null) {
      return;
    }
    return observeResize([element, inner], () => {
      if (stuck.current) {
        pin(element);
      }
      reachTop(element, nearTop.current);
    });
  }, [content, loading, scroller]);

  const onScroll = useCallback(() => {
    const element = scroller.current;
    if (loading || element === null) {
      return;
    }
    const rising = element.scrollTop < lastTop.current;
    lastTop.current = element.scrollTop;
    const atBottom = distanceFromBottom(element) <= NEAR_BOTTOM_PX;
    if (stuck.current && !(atBottom || rising)) {
      pin(element);
      return;
    }
    if (atBottom !== stuck.current) {
      stuck.current = atBottom;
      onBottomChange?.(atBottom);
    }
    queryClient.setQueryData<ReadingPosition>(
      chatKeys.readingPosition(resetKey),
      {
        anchor: atBottom ? null : anchorOf(virtualizer, element),
        bottom: atBottom,
      }
    );
    reachTop(element, nearTop.current);
  }, [loading, onBottomChange, queryClient, resetKey, scroller, virtualizer]);

  return { onScroll };
}
