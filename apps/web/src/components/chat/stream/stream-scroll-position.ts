import type { QueryClient } from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import { type ChatView, messageAnchor } from "@/chat/view/chat-view";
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

export const channelStreamKey = (id: string, target?: string) =>
  `${id}:${target ?? "latest"}`;

export const threadStreamKey = (id: string, thread: string) =>
  `${id}:thread:${thread}`;

export const rememberReading = (client: QueryClient, view: ChatView | null) => {
  if (view?.kind !== "conversation" && view?.kind !== "activity") {
    return null;
  }
  if (!view.conversationId) {
    return null;
  }
  const keys = [channelStreamKey(view.conversationId, messageAnchor(view))];
  if (view.threadId != null) {
    keys.push(threadStreamKey(view.conversationId, view.threadId));
  }
  const saved = keys.map((key) => {
    const query = chatKeys.readingPosition(key);
    return { query, position: client.getQueryData<ReadingPosition>(query) };
  });
  return () => {
    for (const { query, position } of saved) {
      if (position?.anchor) {
        client.setQueryData(query, left(position, Date.now()));
      }
    }
    return view;
  };
};

const bottomGap = (scroller: HTMLElement) =>
  scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;

const isNearBottom = (scroller: HTMLElement) =>
  bottomGap(scroller) <= NEAR_BOTTOM_PX;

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

export const adjustsWhileReading =
  (
    pinned: () => boolean
  ): StreamVirtualizer["shouldAdjustScrollPositionOnItemSizeChange"] =>
  (item, _delta, instance) =>
    !pinned() && item.start < (instance.scrollOffset ?? 0);
