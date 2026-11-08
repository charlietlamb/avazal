import { expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { isThreadReply, messageView } from "@/chat/messages/message-view";

const conversationId = ConversationId.make("chcv_view");
const root = ExternalId.make("1800000000.000100");
const reply = ExternalId.make("1800000001.000100");
const thread = { rootId: root };

test("a reply opens its thread; a root, a plain message or no message opens the channel", () => {
  const replyMessage = { id: reply, thread };
  expect(isThreadReply(replyMessage)).toBe(true);
  expect(messageView(conversationId, replyMessage)).toEqual({
    kind: "conversation",
    conversationId,
    threadId: root,
  });
  const rootMessage = { id: root, thread };
  const plain = { id: reply, thread: null };
  expect(isThreadReply(rootMessage)).toBe(false);
  expect(isThreadReply(plain)).toBe(false);
  for (const message of [rootMessage, plain, null, undefined]) {
    expect(messageView(conversationId, message).threadId).toBeNull();
  }
});
