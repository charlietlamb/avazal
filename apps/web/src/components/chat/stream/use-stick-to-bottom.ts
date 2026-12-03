import { observeResize } from "@avazal/ui/lib/state/observe-resize";
import { useQueryClient } from "@tanstack/react-query";
import {
  type RefObject,
  useCallback,
  useEffectEvent,
  useLayoutEffect,
  useRef,
} from "react";
import { chatKeys } from "@/chat/data/chat-keys";
import {
  adjustsWhileReading,
  anchorOf,
  keptAnchor,
  left,
  pin,
  type ReadingPosition,
  reachTop,
  restore,
  staysAtBottom,
  toTop,
  watchThumbDrag,
} from "@/components/chat/stream/stream-scroll-position";
import type { StreamVirtualizer } from "@/components/chat/stream/use-stream-virtualizer";
import { openTabs } from "@/tabs/store/tab-store";

export function useStickToBottom({
  content,
  fromTop = false,
  loading = false,
  onBottomChange,
  onNearTop,
  resetKey,
  scroller,
  sent,
  tab,
  target,
  virtualizer,
}: {
  readonly content: RefObject<HTMLElement | null>;
  readonly fromTop?: boolean;
  readonly loading?: boolean;
  readonly onBottomChange?: (atBottom: boolean) => void;
  readonly onNearTop?: () => void;
  readonly resetKey: string;
  readonly scroller: RefObject<HTMLElement | null>;
  readonly sent: string | undefined;
  readonly tab?: string;
  readonly target: number | undefined;
  readonly virtualizer: StreamVirtualizer;
}) {
  const queryClient = useQueryClient();
  const stuck = useRef(true);
  const dragging = useRef(false);
  const lastTop = useRef(0);
  const followed = useRef(sent);
  const tabbed = useRef(false);
  const nearTop = useRef(onNearTop);
  useLayoutEffect(() => {
    nearTop.current = onNearTop;
  });
  useLayoutEffect(() => {
    const previous = virtualizer.shouldAdjustScrollPositionOnItemSizeChange;
    Object.assign(virtualizer, {
      shouldAdjustScrollPositionOnItemSizeChange: adjustsWhileReading(
        () => stuck.current || dragging.current
      ),
    });
    return () => {
      Object.assign(virtualizer, {
        shouldAdjustScrollPositionOnItemSizeChange: previous,
      });
    };
  }, [virtualizer]);

  const open = useEffectEvent((element: HTMLElement) => {
    const anchor = keptAnchor(
      queryClient.getQueryData<ReadingPosition>(
        chatKeys.readingPosition(resetKey)
      ),
      tabbed.current,
      Date.now()
    );
    followed.current = sent ?? followed.current;
    if (target !== undefined) {
      stuck.current = false;
      virtualizer.scrollToIndex(target, { align: "center" });
    } else if (fromTop) {
      stuck.current = false;
      toTop(element, virtualizer);
    } else {
      stuck.current = !(anchor && restore(virtualizer, element, anchor));
      if (stuck.current) {
        pin(element, virtualizer);
      }
    }
    lastTop.current = element.scrollTop;
    onBottomChange?.(stuck.current);
  });

  const follow = useEffectEvent((element: HTMLElement) => {
    followed.current = sent;
    stuck.current = true;
    pin(element, virtualizer);
    lastTop.current = element.scrollTop;
    queryClient.setQueryData<ReadingPosition>(
      chatKeys.readingPosition(resetKey),
      { anchor: null, bottom: true, leftAt: null }
    );
    onBottomChange?.(true);
  });

  /* Runs before the tab strip adopts this stream, so it sees whether the reader already had it open in a tab. */
  useLayoutEffect(() => {
    tabbed.current =
      tab !== undefined && openTabs().some((open) => open.id === tab);
    return () => {
      queryClient.setQueryData<ReadingPosition>(
        chatKeys.readingPosition(resetKey),
        (saved) => left(saved, Date.now())
      );
    };
  }, [queryClient, resetKey, tab]);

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
  }, [content, loading, scroller, virtualizer]);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (loading || element === null) {
      return;
    }
    return watchThumbDrag(element, (held) => {
      dragging.current = held;
      element.toggleAttribute("data-thumb-held", held);
      if (!held) {
        Object.assign(virtualizer, { scrollOffset: element.scrollTop });
        reachTop(element, nearTop.current);
      }
    });
  }, [loading, scroller, virtualizer]);

  const onScroll = () => {
    const element = scroller.current;
    if (loading || element === null) {
      return;
    }
    const rising = element.scrollTop < lastTop.current;
    lastTop.current = element.scrollTop;
    const atBottom = staysAtBottom(element, rising);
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
        leftAt: null,
      }
    );
    if (!dragging.current) {
      Object.assign(virtualizer, { scrollOffset: element.scrollTop });
      reachTop(element, nearTop.current);
    }
  };

  const pinned = useCallback(() => stuck.current, []);

  const release = useCallback(() => {
    stuck.current = false;
    onBottomChange?.(false);
  }, [onBottomChange]);

  return { onScroll, pinned, release };
}
