import { expect, test } from "bun:test";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { typingIn } from "./realtime-model";
import { realtimeStore } from "./realtime-store";
import { useTypingClearsOnMessage } from "./use-realtime";

const workspaceId = ChatWorkspaceId.make("chws_typing");
const conversationId = ConversationId.make("chcv_typing");
const bob = ExternalId.make("U0BOB");
const maya = ExternalId.make("U0MAYA");

const message = (index: number, memberId: ExternalId): ChatMessage => ({
  conversationId,
  id: ExternalId.make(`${1_800_000_000 + index}.000100`),
  sentAt: new Date(1_800_000_000_000 + index * 1000),
  author: { _tag: "Member", memberId },
  kind: "message",
  system: null,
  content: {
    blocks: [
      { _tag: "Section", inlines: [{ _tag: "Text", text: `m${index}` }] },
    ],
  },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
});

function Stream({ messages }: { readonly messages: readonly ChatMessage[] }) {
  useTypingClearsOnMessage(conversationId, null, messages);
  return null;
}

const typing = (memberId: ExternalId) =>
  realtimeStore.typing({
    workspaceId,
    conversationId,
    threadRootId: null,
    memberId,
  });

const typists = () =>
  typingIn(realtimeStore.snapshot().state, conversationId, null, Date.now());

test("a typist's message landing clears them, but opening the stream does not", async () => {
  const window = new Window();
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
  const root = createRoot(window.document.createElement("div") as never);
  try {
    typing(bob);
    typing(maya);
    const opened = [message(1, bob)];
    await act(() => root.render(<Stream messages={opened} />));
    expect(typists()).toEqual([bob, maya]);

    await act(() =>
      root.render(<Stream messages={[...opened, message(2, bob)]} />)
    );
    expect(typists()).toEqual([maya]);
  } finally {
    await act(() => {
      root.unmount();
    });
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
