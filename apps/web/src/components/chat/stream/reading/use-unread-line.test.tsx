import { expect, spyOn, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { act } from "react";
import type { StreamItem } from "@/chat/messages/stream-items";
import { useUnreadLine } from "@/components/chat/stream/reading/use-unread-line";
import type { StreamVirtualizer } from "@/components/chat/stream/use-stream-virtualizer";
import { renderHook, withDom } from "@/testing/render-hook";

const conversationId = ConversationId.make("chcv_general");
const message: ChatMessage = {
  conversationId,
  id: ExternalId.make("1800000001.000100"),
  sentAt: new Date(0),
  author: { _tag: "Unknown" },
  kind: "message",
  system: null,
  content: { blocks: [] },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
};

const item: StreamItem = {
  kind: "message",
  key: message.id,
  grouped: false,
  message,
};

test("scroll tracking skips row geometry until there is an unread line", () =>
  withDom(async (window) => {
    const scroller = document.createElement("div");
    const line = document.createElement("div");
    const row = document.createElement("div");
    line.setAttribute("data-new-line", "");
    line.setAttribute("data-index", "0");
    row.setAttribute("data-index", "1");
    scroller.append(line, row);
    const rect = (top: number, height: number) =>
      new window.DOMRect(0, top, 100, height);
    spyOn(scroller, "getBoundingClientRect").mockReturnValue(rect(0, 100));
    const measureLine = spyOn(line, "getBoundingClientRect").mockReturnValue(
      rect(10, 10)
    );
    const measure = spyOn(row, "getBoundingClientRect").mockReturnValue(
      rect(20, 20)
    );
    const virtualizer = {
      scrollElement: scroller,
      measurementsCache: [{ start: 10 }],
    } as unknown as StreamVirtualizer;
    let items: readonly StreamItem[] = [item];
    const probe = await renderHook(() =>
      useUnreadLine({
        atBottom: true,
        conversationId,
        items,
        landOnLine: true,
        pinned: () => true,
        release: () => undefined,
        virtualizer,
      })
    );
    try {
      await act(() => probe.current().track());
      expect(measure).not.toHaveBeenCalled();
      expect(probe.current().caughtUp).toBe(true);

      items = [{ kind: "new", key: "new", read: false }, item];
      await probe.rerender();
      expect(measure).toHaveBeenCalledTimes(1);
      expect(measureLine).toHaveBeenCalledTimes(1);
      expect(probe.current().seenThrough?.id).toBe(message.id);
    } finally {
      await probe.unmount();
    }
  }));
