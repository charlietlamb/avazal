import type { StreamVirtualizer } from "@/components/chat/use-stream-virtualizer";

const NEAR_BOTTOM_PX = 48;
const NEAR_TOP_PX = 1200;
const PRELOAD_SCREENS = 4;

export interface Anchor {
  readonly key: string;
  readonly offset: number;
}

export interface ReadingPosition {
  readonly anchor: Anchor | null;
  readonly bottom: boolean;
}

export const isNearBottom = (scroller: HTMLElement) =>
  scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <=
  NEAR_BOTTOM_PX;

export const reachTop = (scroller: HTMLElement, onNearTop?: () => void) => {
  if (
    scroller.scrollTop <
    Math.max(NEAR_TOP_PX, scroller.clientHeight * PRELOAD_SCREENS)
  ) {
    onNearTop?.();
  }
};

/* The virtualizer corrects row resizes from its cached offset, which only refreshes on the next scroll event; a stale one would scroll a pinned stream back up. */
export const pin = (scroller: HTMLElement, virtualizer: StreamVirtualizer) => {
  scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight;
  virtualizer.scrollOffset = scroller.scrollTop;
};

export const anchorOf = (
  virtualizer: StreamVirtualizer,
  scroller: HTMLElement
): Anchor | null => {
  const row = virtualizer.getVirtualItemForOffset(scroller.scrollTop);
  return row === undefined
    ? null
    : { key: String(row.key), offset: scroller.scrollTop - row.start };
};

export const restore = (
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

/* While pinned, useStickToBottom owns the scroll position; the virtualizer's own resize correction would read as the user scrolling up. */
export const adjustsWhileReading =
  (
    pinned: () => boolean
  ): StreamVirtualizer["shouldAdjustScrollPositionOnItemSizeChange"] =>
  (item, _delta, instance) =>
    !pinned() && item.start < (instance.scrollOffset ?? 0);
