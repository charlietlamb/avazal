import { expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { type StreamItem, streamItems } from "@/chat/messages/stream-items";
import { useReadLine } from "@/components/chat/stream/reading/use-read-line";

const general = ConversationId.make("chcv_general");
const design = ConversationId.make("chcv_design");
const me = ExternalId.make("U0ME");
const now = new Date("2026-10-25T12:00:00Z");

const message = (id: string, minute: number): ChatMessage => ({
  conversationId: general,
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

const first = message("1", 1);
const second = message("2", 2);
const messages = [first, second];

const unread = streamItems(
  messages,
  { conversationId: general, messageId: first.id, at: first.sentAt },
  me,
  now,
  "UTC"
);
const read = streamItems(
  messages,
  { conversationId: general, messageId: second.id, at: second.sentAt },
  me,
  now,
  "UTC"
);

const lines = (items: readonly StreamItem[]) =>
  items.flatMap((item) => (item.kind === "new" ? [item.read] : []));

interface Probe {
  items: readonly StreamItem[];
}

function Stream({
  conversationId,
  items,
  probe,
}: {
  readonly conversationId: ConversationId;
  readonly items: readonly StreamItem[];
  readonly probe: Probe;
}) {
  probe.items = useReadLine({ conversationId, items });
  return null;
}

const mount = () => {
  const window = new Window();
  Object.assign(globalThis, {
    window,
    document: window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const host = window.document.createElement("div");
  const root = createRoot(host as unknown as HTMLElement);
  const probe: Probe = { items: [] };
  const render = (
    conversationId: ConversationId,
    items: readonly StreamItem[]
  ) =>
    act(() =>
      root.render(
        <Stream conversationId={conversationId} items={items} probe={probe} />
      )
    );
  return { probe, render, root };
};

test("reading the New line keeps its row as a read line", async () => {
  const stream = mount();
  await stream.render(general, unread);
  expect(lines(stream.probe.items)).toEqual([false]);
  await stream.render(general, read);
  expect(lines(stream.probe.items)).toEqual([true]);
  expect(stream.probe.items.length).toBe(unread.length);
  act(() => stream.root.unmount());
});

test("reading part way holds the New line where it opened", async () => {
  const third = message("3", 3);
  const at = (cursor: ChatMessage) =>
    streamItems(
      [first, second, third],
      { conversationId: general, messageId: cursor.id, at: cursor.sentAt },
      me,
      now,
      "UTC"
    );
  const stream = mount();
  await stream.render(general, at(first));
  const opened = stream.probe.items;
  await stream.render(general, at(second));
  expect(stream.probe.items).toEqual(opened);
  await stream.render(general, at(third));
  expect(lines(stream.probe.items)).toEqual([true]);
  expect(stream.probe.items.findIndex((item) => item.kind === "new")).toBe(
    opened.findIndex((item) => item.kind === "new")
  );
  act(() => stream.root.unmount());
});

test("leaving the conversation drops the read line", async () => {
  const stream = mount();
  await stream.render(general, unread);
  await stream.render(general, read);
  await stream.render(design, read);
  expect(lines(stream.probe.items)).toEqual([]);
  act(() => stream.root.unmount());
});

test("a conversation opened already read has no line", async () => {
  const stream = mount();
  await stream.render(general, read);
  expect(lines(stream.probe.items)).toEqual([]);
  act(() => stream.root.unmount());
});
