import { expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { MessageActions } from "@/chat/messages/message-mutations";
import { EMPTY_MESSAGE_UI } from "@/chat/messages/message-ui-store";
import { MessageActionsProvider } from "@/components/chat/message/message-actions-context";
import { useAutoRead } from "@/components/chat/stream/reading/use-auto-read";

const conversationId = ConversationId.make("chcv_auto_read");
const threadRootId = ExternalId.make("1800000000.000100");

const reply: ChatMessage = {
  conversationId,
  id: ExternalId.make("1800000001.000100"),
  sentAt: new Date(1_800_000_001_000),
  author: { _tag: "Member", memberId: ExternalId.make("U0BOB") },
  kind: "message",
  system: null,
  content: {
    blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: "hi" }] }],
  },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
};

const unused = () => Promise.resolve();

const actionsWith = (markRead: MessageActions["markRead"]): MessageActions => ({
  copyLink: unused,
  copyText: unused,
  edit: unused,
  forward: unused,
  markRead,
  markUnread: unused,
  openInProvider: unused,
  pin: unused,
  react: unused,
  remove: unused,
  runAction: unused,
});

function Thread() {
  useAutoRead({
    conversationId,
    cursor: null,
    enabled: true,
    messages: [reply],
    threadRootId,
  });
  return null;
}

const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 700)));

test("a thread read that fails is sent again when the thread reopens", async () => {
  const window = new Window();
  window.document.hasFocus = () => true;
  const globals = ["window", "document", "IS_REACT_ACT_ENVIRONMENT"] as const;
  const previous = globals.map((name) =>
    Object.getOwnPropertyDescriptor(globalThis, name)
  );
  const install = [window, window.document, true];
  for (const [index, name] of globals.entries()) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      value: install[index],
    });
  }
  const outcomes = [false, true];
  const sent: string[] = [];
  const actions = actionsWith(({ messageId }) => {
    sent.push(messageId);
    return Promise.resolve(outcomes.shift() ?? true);
  });
  const open = () => {
    const root = createRoot(window.document.createElement("div") as never);
    root.render(
      <MessageActionsProvider actions={actions} initial={EMPTY_MESSAGE_UI}>
        <Thread />
      </MessageActionsProvider>
    );
    return root;
  };
  try {
    for (let visit = 0; visit < 3; visit += 1) {
      const root = await act(open);
      await settle();
      await act(() => root.unmount());
    }
    expect(sent).toEqual([reply.id, reply.id]);
  } finally {
    for (const [index, name] of globals.entries()) {
      const descriptor = previous[index];
      if (descriptor === undefined) {
        Reflect.deleteProperty(globalThis, name);
      } else {
        Object.defineProperty(globalThis, name, descriptor);
      }
    }
    await window.happyDOM.abort();
  }
});
