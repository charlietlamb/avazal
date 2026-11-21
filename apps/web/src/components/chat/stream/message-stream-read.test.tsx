import { describe, expect, test } from "bun:test";
import { chatBoard } from "@avazal/fixtures/chat-boards";
import type { Conversation } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { MessageActions } from "@/chat/messages/message-mutations";
import { EMPTY_MESSAGE_UI } from "@/chat/messages/message-ui-store";
import { streamItems } from "@/chat/messages/stream-items";
import { MessageActionsProvider } from "@/components/chat/message/message-actions-context";
import { MessageStream } from "@/components/chat/stream/message-stream";
import { fixtureConversation } from "@/components/dev/chat/fixtures/chat-fixture-board";
import { withDom } from "@/testing/render-hook";

const NOW = new Date("2026-10-21T10:15:00Z");
const board = chatBoard(NOW);
const entry = board.conversations.find(
  (candidate) => candidate.fields.kind === "channel"
);
if (entry === undefined) {
  throw new Error("The board has a channel.");
}
const conversation: Conversation = fixtureConversation(entry);

const message: ChatMessage = {
  conversationId: conversation.id,
  id: ExternalId.make("1800000001.000100"),
  sentAt: new Date(1_800_000_001_000),
  author: { _tag: "Member", memberId: board.me },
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

const READ_SETTLE_MS = 800;

const readsSent = (enabled: boolean) =>
  withDom(async (window) => {
    window.document.hasFocus = () => true;
    Object.defineProperty(window, "innerHeight", { value: 0 });
    const sent: string[] = [];
    const actions: MessageActions = {
      copyLink: unused,
      copyText: unused,
      edit: unused,
      forward: unused,
      markRead: ({ messageId }) => {
        sent.push(messageId);
        return Promise.resolve(true);
      },
      markUnread: unused,
      openInProvider: unused,
      pin: unused,
      react: unused,
      remove: unused,
      runAction: unused,
    };
    const root = createRoot(document.createElement("div"));
    await act(() => {
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <MessageActionsProvider actions={actions} initial={EMPTY_MESSAGE_UI}>
            <MessageStream
              autoRead={{ cursor: null, enabled, messages: [message] }}
              backfilling={false}
              conversation={conversation}
              hasOlder={false}
              historyCut={false}
              intro={null}
              items={streamItems([message], null, board.me, NOW)}
              older={{
                load: () => undefined,
                loading: false,
                warm: () => undefined,
              }}
              provider={null}
            />
          </MessageActionsProvider>
        </QueryClientProvider>
      );
      return Promise.resolve();
    });
    await act(
      () => new Promise<void>((resolve) => setTimeout(resolve, READ_SETTLE_MS))
    );
    await act(() => {
      root.unmount();
      return Promise.resolve();
    });
    return sent;
  });

describe("MessageStream reading", () => {
  test("a caught-up stream marks its newest message read", async () => {
    expect(await readsSent(true)).toEqual([message.id]);
  });

  test("a stream the screen may not mark read sends nothing", async () => {
    expect(await readsSent(false)).toEqual([]);
  });
});
