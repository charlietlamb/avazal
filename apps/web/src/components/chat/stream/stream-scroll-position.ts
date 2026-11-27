import type { StreamVirtualizer } from "@/components/chat/stream/use-stream-virtualizer";

const NEAR_BOTTOM_PX = 48;
const NEAR_TOP_PX = 1200;
const PRELOAD_SCREENS = 4;
const KEEP_READING_MS = 2 * 60_000;

export interface Anchor {
  readonly key: string;
  readonly offset: number;
}

export interface ReadingPosition {
  readonly anchor: Anchor | null;
  readonly bottom: boolean;
  readonly leftAt: number | null;
}

/* A stream opens at the bottom unless the reader left it moments ago or kept it open in another tab. */
export const keptAnchor = (
  saved: ReadingPosition | undefined,
  tabbed: boolean,
  now: number
): Anchor | null => {
  const recent = saved?.leftAt != null && now - saved.leftAt < KEEP_READING_MS;
  return tabbed || recent ? (saved?.anchor ?? null) : null;
};

export const left = (
  saved: ReadingPosition | undefined,
  now: number
): ReadingPosition | undefined =>
  saved === undefined ? undefined : { ...saved, leftAt: now };

const bottomGap = (scroller: HTMLElement) =>
  scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;

const isNearBottom = (scroller: HTMLElement) =>
  bottomGap(scroller) <= NEAR_BOTTOM_PX;

/* Scrolling back down within the margin settles at the bottom, but scrolling up out of it lets go at once; otherwise the next row resize pins the reader back and a trackpad's small steps never escape. Shrinking content clamps scrollTop to the end, so it never reads as leaving. */
export const staysAtBottom = (scroller: HTMLElement, rising: boolean) =>
  isNearBottom(scroller) && !(rising && bottomGap(scroller) > 1);

export const reachTop = (scroller: HTMLElement, onNearTop?: () => void) => {
  if (
    scroller.scrollTop <
    Math.max(NEAR_TOP_PX, scroller.clientHeight * PRELOAD_SCREENS)
  ) {
    onNearTop?.();
  }
};

/* Any scroll write while the scrollbar thumb is held desyncs the browser's drag from the rendered rows and paints a blank viewport. */
export const watchThumbDrag = (
  scroller: HTMLElement,
  onChange: (held: boolean) => void
) => {
  const release = () => onChange(false);
  const press = (event: PointerEvent) => {
    if (event.target === scroller && event.offsetX >= scroller.clientWidth) {
      onChange(true);
      scroller.ownerDocument.addEventListener("pointerup", release, {
        once: true,
      });
    }
  };
  scroller.addEventListener("pointerdown", press);
  return () => {
    scroller.removeEventListener("pointerdown", press);
    scroller.ownerDocument.removeEventListener("pointerup", release);
  };
};

/* The virtualizer corrects row resizes from its cached offset, which only refreshes on the next scroll event; a stale one, still from the last conversation, would scroll the stream off the reader's place. */
export const pin = (scroller: HTMLElement, virtualizer: StreamVirtualizer) => {
  scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight;
  virtualizer.scrollOffset = scroller.scrollTop;
};

export const toTop = (
  scroller: HTMLElement,
  virtualizer: StreamVirtualizer
) => {
  scroller.scrollTop = 0;
  virtualizer.scrollOffset = 0;
};

/* Row starts count from the virtual list, which sits below the history edge, and the edge changes height as older pages load. */
const listTop = (virtualizer: StreamVirtualizer, scroller: HTMLElement) => {
  for (const element of virtualizer.elementsCache.values()) {
    const list = element.isConnected ? element.parentElement : null;
    if (list !== null) {
      return (
        list.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop
      );
    }
  }
  return 0;
};

export const anchorOf = (
  virtualizer: StreamVirtualizer,
  scroller: HTMLElement
): Anchor | null => {
  const offset = scroller.scrollTop - listTop(virtualizer, scroller);
  const row = virtualizer.getVirtualItemForOffset(offset);
  return row === undefined
    ? null
    : { key: String(row.key), offset: offset - row.start };
};

/* measurementsCache only catches up with rows resized since the last render when the virtualizer next measures, which getTotalSize forces. */
const measured = (virtualizer: StreamVirtualizer) => {
  virtualizer.getTotalSize();
  return virtualizer.measurementsCache;
};

export const restore = (
  virtualizer: StreamVirtualizer,
  scroller: HTMLElement,
  anchor: Anchor
) => {
  const row = measured(virtualizer).find((item) => item.key === anchor.key);
  if (row !== undefined) {
    scroller.scrollTop =
      listTop(virtualizer, scroller) + row.start + anchor.offset;
    virtualizer.scrollOffset = scroller.scrollTop;
  }
  return row !== undefined;
};

/* While pinned, useStickToBottom owns the scroll position; the virtualizer's own resize correction would read as the user scrolling up. */
export const adjustsWhileReading =
  (
    pinned: () => boolean
  ): StreamVirtualizer["shouldAdjustScrollPositionOnItemSizeChange"] =>
  (item, _delta, instance) =>
    !pinned() && item.start < (instance.scrollOffset ?? 0);
