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
import {
  adjustsWhileReading,
  anchorOf,
  isNearBottom,
  pin,
  type ReadingPosition,
  reachTop,
  restore,
  watchThumbDrag,
} from "@/components/chat/stream-scroll-position";
import type { StreamVirtualizer } from "@/components/chat/use-stream-virtualizer";

export function useStickToBottom({
  content,
  loading = false,
  onBottomChange,
  onNearTop,
  resetKey,
  scroller,
  sent,
  target,
  virtualizer,
}: {
  readonly content: RefObject<HTMLElement | null>;
  readonly loading?: boolean;
  readonly onBottomChange?: (atBottom: boolean) => void;
  readonly onNearTop?: () => void;
  readonly resetKey: string;
  readonly scroller: RefObject<HTMLElement | null>;
  readonly sent: string | undefined;
  readonly target: number | undefined;
  readonly virtualizer: StreamVirtualizer;
}) {
  const queryClient = useQueryClient();
  const stuck = useRef(true);
  const dragging = useRef(false);
  const lastTop = useRef(0);
  const followed = useRef(sent);
  const nearTop = useRef(onNearTop);
  useLayoutEffect(() => {
    nearTop.current = onNearTop;
  });
  useLayoutEffect(() => {
    virtualizer.shouldAdjustScrollPositionOnItemSizeChange =
      adjustsWhileReading(() => stuck.current || dragging.current);
  }, [virtualizer]);

  const open = useEffectEvent((element: HTMLElement) => {
    const saved = queryClient.getQueryData<ReadingPosition>(
      chatKeys.readingPosition(resetKey)
    );
    followed.current = sent ?? followed.current;
    stuck.current = target === undefined ? (saved?.bottom ?? true) : false;
    if (target !== undefined) {
      virtualizer.scrollToIndex(target, { align: "center" });
    } else if (stuck.current) {
      pin(element, virtualizer);
    } else if (saved?.anchor) {
      restore(virtualizer, element, saved.anchor);
    }
    onBottomChange?.(stuck.current);
  });

  const follow = useEffectEvent((element: HTMLElement) => {
    followed.current = sent;
    stuck.current = true;
    pin(element, virtualizer);
    lastTop.current = element.scrollTop;
    queryClient.setQueryData<ReadingPosition>(
      chatKeys.readingPosition(resetKey),
      { anchor: null, bottom: true }
    );
    onBottomChange?.(true);
  });

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!loading && element !== null) {
      open(element);
    }
  }, [loading, resetKey, scroller]);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (
      !loading &&
      element !== null &&
      sent !== undefined &&
      sent !== followed.current
    ) {
      follow(element);
    }
  }, [loading, scroller, sent]);

  useLayoutEffect(() => {
    const element = scroller.current;
    const inner = content.current;
    if (loading || element === null || inner === null) {
      return;
    }
    return observeResize([element, inner], () => {
      if (stuck.current) {
        pin(element, virtualizer);
      }
      if (!dragging.current) {
        reachTop(element, nearTop.current);
      }
    });
  }, [content, loading, scroller]);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (loading || element === null) {
      return;
    }
    return watchThumbDrag(element, (held) => {
      dragging.current = held;
      element.toggleAttribute("data-thumb-held", held);
      if (!held) {
        virtualizer.scrollOffset = element.scrollTop;
        reachTop(element, nearTop.current);
      }
    });
  }, [loading, scroller, virtualizer]);

  const onScroll = useCallback(() => {
    const element = scroller.current;
    if (loading || element === null) {
      return;
    }
    const rising = element.scrollTop < lastTop.current;
    lastTop.current = element.scrollTop;
    const atBottom = isNearBottom(element);
    if (stuck.current && !(atBottom || rising)) {
      pin(element, virtualizer);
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
    if (!dragging.current) {
      virtualizer.scrollOffset = element.scrollTop;
      reachTop(element, nearTop.current);
    }
  }, [loading, onBottomChange, queryClient, resetKey, scroller, virtualizer]);

  return { onScroll };
}
