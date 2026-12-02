import { expect, jest, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { retryDelay } from "@/chat/media/image-load";
import { MessagePayload } from "@/components/chat/message/layout/message-payload";
import { withDom } from "@/testing/render-hook";

const message: ChatMessage = {
  conversationId: ConversationId.make("chcv_general"),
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

const withUnfurl = (url: string, thumbUrl: string): ChatMessage => ({
  ...message,
  attachments: [
    {
      _tag: "Unfurl",
      url,
      thumbUrl,
      title: null,
      text: null,
      imageUrl: null,
      imageSize: null,
      service: null,
      serviceIconUrl: null,
    },
  ],
});

test("updating a failed link unfurl shows the new preview", () =>
  withDom(async () => {
    jest.useFakeTimers();
    const host = document.createElement("div");
    const root = createRoot(host);
    try {
      const failed = withUnfurl(
        "https://example.com/first",
        "https://example.com/broken.png"
      );
      await act(() =>
        root.render(<MessagePayload message={failed} tone="default" />)
      );
      for (const attempt of [0, 1]) {
        await act(() => {
          jest.advanceTimersByTime(retryDelay(attempt));
        });
      }
      expect(host.querySelector("[data-image-unavailable]")).not.toBeNull();

      const thumb =
        "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
      const edited = {
        ...withUnfurl("https://example.com/first", thumb),
        editedAt: new Date(1),
      };
      await act(() =>
        root.render(<MessagePayload message={edited} tone="default" />)
      );

      expect(host.querySelector("img")?.getAttribute("src")).toBe(thumb);
      expect(host.querySelector("[data-image-unavailable]")).toBeNull();
    } finally {
      await act(() => root.unmount());
      jest.useRealTimers();
    }
  }));

test("moving a link unfurl keeps its mounted preview", () =>
  withDom(async () => {
    const host = document.createElement("div");
    const root = createRoot(host);
    const first = withUnfurl(
      "https://example.com/first",
      "https://example.com/first.png"
    );
    const second = withUnfurl(
      "https://example.com/second",
      "https://example.com/second.png"
    );
    try {
      await act(() =>
        root.render(<MessagePayload message={first} tone="default" />)
      );
      const preview = host.querySelector("img");
      expect(preview).not.toBeNull();
      const edited = {
        ...first,
        attachments: [...second.attachments, ...first.attachments],
      };
      await act(() =>
        root.render(<MessagePayload message={edited} tone="default" />)
      );
      expect(
        host.querySelector('img[src="https://example.com/first.png"]')
      ).toBe(preview);
    } finally {
      await act(() => root.unmount());
    }
  }));
