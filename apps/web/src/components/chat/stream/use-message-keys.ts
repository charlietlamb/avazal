import type { RefObject } from "react";
import { stepMessage } from "@/chat/messages/message-step";
import type { StreamItem } from "@/chat/messages/stream-items";
import { useMessageActions } from "@/components/chat/message/message-actions-context";
import { chatKeyBlocked } from "@/components/chat/shell/chat-key-blocked";
import type { StreamVirtualizer } from "@/components/chat/stream/use-stream-virtualizer";
import { useCommandKeys } from "@/keyboard/use-command-keys";

const TOP_GAP_PX = 22;
const BOTTOM_GAP_PX = 8;

const visibleBottom = (scroller: HTMLElement) =>
  Math.min(
    scroller.getBoundingClientRect().bottom,
    (
      scroller.querySelector("[data-typing-line]") ??
      scroller.querySelector("[data-stream-footer]")
    )?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY
  );

const lastRowInView = (scroller: HTMLElement) => {
  const bottom = visibleBottom(scroller);
  const row = [
    ...scroller.querySelectorAll<HTMLElement>("[data-index]"),
  ].findLast((candidate) => candidate.getBoundingClientRect().top < bottom);
  return row === undefined ? null : Number(row.dataset.index);
};

const reveal = (scroller: HTMLElement, row: Element) => {
  const box = row.getBoundingClientRect();
  const above = box.top - scroller.getBoundingClientRect().top - TOP_GAP_PX;
  const below = box.bottom - visibleBottom(scroller) + BOTTOM_GAP_PX;
  if (above < 0) {
    scroller.scrollTop += above;
  } else if (below > 0) {
    scroller.scrollTop += Math.min(above, below);
  }
};

export function useMessageKeys({
  enabled,
  items,
  scroller,
  virtualizer,
}: {
  readonly enabled: boolean;
  readonly items: readonly StreamItem[];
  readonly scroller: RefObject<HTMLDivElement | null>;
  readonly virtualizer: StreamVirtualizer;
}) {
  const value = useMessageActions();
  const step = (by: 1 | -1) => {
    const element = scroller.current;
    if (value === null || element === null) {
      return false;
    }
    const { hovered } = value.store.get();
    const current =
      hovered?.place === "stream"
        ? items.findIndex(
            (item) =>
              item.kind === "message" && item.message.id === hovered.message.id
          )
        : -1;
    const next =
      current === -1
        ? stepMessage(items, (lastRowInView(element) ?? items.length) + 1, -1)
        : stepMessage(items, current, by);
    if (next === null) {
      return false;
    }
    value.store.set({ hovered: { message: next.message, place: "stream" } });
    const row = element.querySelector(`[data-index="${next.index}"]`);
    if (row === null) {
      virtualizer.scrollToIndex(next.index, { align: "center" });
    } else {
      reveal(element, row);
    }
    return true;
  };
  useCommandKeys(
    { "chat.next": () => step(1), "chat.prev": () => step(-1) },
    { enabled, ignore: chatKeyBlocked }
  );
}
