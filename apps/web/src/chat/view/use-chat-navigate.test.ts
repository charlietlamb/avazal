import { expect, test } from "bun:test";
import { ConversationId } from "@avazal/schema/chat/ids";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import { conversationSearch } from "@/chat/view/use-chat-navigate";

test("conversationSearch opens the conversation without a thread, keeping other search keys", () => {
  const conversationId = ConversationId.make("chcv_navigate");
  const prev = { keep: "yes", thread: "1800000000.000100" };
  expect(conversationSearch(conversationId)(prev)).toEqual(
    patchChatSearch({ kind: "conversation", conversationId, threadId: null })(
      prev
    )
  );
  expect(conversationSearch(conversationId)(prev)).toMatchObject({
    conversation: conversationId,
    keep: "yes",
    thread: undefined,
  });
});
