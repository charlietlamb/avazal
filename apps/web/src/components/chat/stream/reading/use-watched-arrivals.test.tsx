import { expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { Window } from "happy-dom";
import { act, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { type StreamItem, streamItems } from "@/chat/messages/stream-items";
import { useWatchedArrivals } from "@/components/chat/stream/reading/use-watched-arrivals";

const conversationId = ConversationId.make("chcv_watched");
const me = ExternalId.make("U0ME");
const now = new Date("2026-10-25T12:00:00Z");

const message = (id: string, minute: number): ChatMessage => ({
  conversationId,
  id: ExternalId.make(id),
  sentAt: new Date(now.getTime() - (60 - minute) * 60_000),
  author: { _tag: "Member", memberId: ExternalId.make("U0BOB") },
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
});

const read = message("1", 1);
const arrival = message("2", 2);

const itemsReadThrough = (messages: readonly ChatMessage[]) =>
  streamItems(
    messages,
    { conversationId, messageId: read.id, at: read.sentAt },
    me,
    now,
    "UTC"
  );

const keys = (items: readonly StreamItem[]) => items.map((item) => item.key);

interface Probe {
  items: readonly StreamItem[];
}

function Stream({
  atBottom,
  heldUnread,
  items,
  probe,
}: {
  readonly atBottom: boolean;
  readonly heldUnread: boolean;
  readonly items: readonly StreamItem[];
  readonly probe: (items: Probe["items"]) => void;
}) {
  const recorded = useWatchedArrivals({
    atBottom,
    conversationId,
    heldUnread,
    items,
    loading: false,
  });
  useLayoutEffect(() => probe(recorded), [probe, recorded]);
  return null;
}

const mount = () => {
  const window = new Window();
  Object.assign(window.document, { hasFocus: () => true });
  Object.assign(globalThis, {
    window,
    document: window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const host = window.document.createElement("div");
  const root = createRoot(host as unknown as HTMLElement);
  const probe: Probe = { items: [] };
  const update = (items: Probe["items"]) => {
    probe.items = items;
  };
  const render = (
    items: readonly StreamItem[],
    atBottom: boolean,
    heldUnread = false
  ) =>
    act(() =>
      root.render(
        <Stream
          atBottom={atBottom}
          heldUnread={heldUnread}
          items={items}
          probe={update}
        />
      )
    );
  return { probe, render, root };
};

test("a message arriving while you watch the bottom gets no New line", async () => {
  const stream = mount();
  await stream.render(itemsReadThrough([read]), true);
  await stream.render(itemsReadThrough([read, arrival]), true);
  expect(keys(stream.probe.items)).not.toContain("new");
  act(() => stream.root.unmount());
});

test("a message arriving while you read history keeps its New line", async () => {
  const stream = mount();
  await stream.render(itemsReadThrough([read]), false);
  await stream.render(itemsReadThrough([read, arrival]), false);
  expect(keys(stream.probe.items)).toContain("new");
  act(() => stream.root.unmount());
});

test("unread messages already there when you open keep their New line", async () => {
  const stream = mount();
  await stream.render(itemsReadThrough([read, arrival]), true);
  expect(keys(stream.probe.items)).toContain("new");
  act(() => stream.root.unmount());
});

test("marking a watched message unread restores its New line", async () => {
  const stream = mount();
  const unread = itemsReadThrough([read, arrival]);
  await stream.render(itemsReadThrough([read]), true);
  await stream.render(unread, true);
  expect(keys(stream.probe.items)).not.toContain("new");
  await stream.render(unread, true, true);
  expect(keys(stream.probe.items)).toContain("new");
  act(() => stream.root.unmount());
});
