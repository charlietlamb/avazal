import { describe, expect, test } from "bun:test";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import type { ThreadRow } from "@avazal/schema/mail/ai";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { Effect } from "effect";
import { messageProvider, sourceHint } from "./route";
import { mailConversation, replyDraft, scheduledSend } from "./shape-mail";
import {
  chatConversation,
  chatDraft,
  chatMessages,
  chatScheduled,
} from "./shape-slack";

const CONVERSATION = "chcv_abc" as never;
const message = {
  conversationId: CONVERSATION,
  id: "1700000000.000100",
  sentAt: new Date(0),
  author: { _tag: "Unknown" },
  content: plainRichText("hi"),
  thread: { rootId: "1700000000.000001" },
} as never;

describe("public message ids and urls", () => {
  test("a chat message has its public id and an Avazal url", () => {
    const [shaped] = [chatMessages([])(message)];
    expect(shaped?.id).toBe("chcv_abc@1700000000.000100");
    expect(shaped?.url).toBe(objectUrl(CONVERSATION, "1700000000.000100"));
    expect(shaped?.thread).toBe("chcv_abc@1700000000.000001");
    expect(shaped?.markdown).toBe("hi");
  });

  test("chat drafts and scheduled messages use their composite ids", () => {
    const draft = chatDraft({
      conversationId: CONVERSATION,
      threadRootId: "1.1" as never,
      content: plainRichText("hi"),
      files: [],
      source: "avazal",
      updatedAt: new Date(0),
    });
    expect(draft.id).toBe("chcv_abc@1.1:draft");
    expect(draft.url).toBe(objectUrl(CONVERSATION));
    const scheduled = chatScheduled({
      id: "Q1" as never,
      conversationId: CONVERSATION,
      threadRootId: null,
      sendAt: new Date(0),
      content: plainRichText("hi"),
    });
    expect(scheduled.id).toBe("chcv_abc:scheduled:Q1");
    expect(scheduled.state).toBe("scheduled");
  });

  test("a conversation carries its url", () => {
    const conversation = chatConversation({
      id: CONVERSATION,
      name: "general",
      kind: "channel",
      dmMemberId: null,
      archived: false,
      latestMessageAt: null,
    } as never);
    expect(conversation.url).toBe(objectUrl(CONVERSATION));
    expect(conversation.title).toBe("general");
  });

  test("email threads, reply drafts and scheduled sends keep their prefixes", () => {
    const row = {
      id: "mthr_1",
      accountId: "macc_1",
      subject: "Hello",
      unread: true,
      lastMessageAt: new Date(0),
    } as unknown as ThreadRow;
    expect(mailConversation(row).url).toBe(objectUrl("mthr_1"));
    const draft = replyDraft(row, {
      id: "mdrf_1",
      status: { _tag: "Ready", draft: { body: "Hi", gaps: [] } },
      editedBody: null,
      recipients: { to: [], cc: [] },
      attachments: [],
    } as never);
    expect(draft).toMatchObject({
      id: "mdrf_1",
      state: "draft",
      markdown: "Hi",
      url: objectUrl("mthr_1"),
    });
    expect(
      scheduledSend({
        id: "mout_1",
        subject: "S",
        to: [],
        body: "b",
        attachments: [],
        sendAt: new Date(0),
      } as never).state
    ).toBe("scheduled");
  });

  test("ids route to the Slack or mail provider", async () => {
    const sends = (hints: readonly (string | undefined)[]) =>
      Effect.runPromise(
        Effect.map(messageProvider(hints), (provider) =>
          provider.sends({ conversation: "mthr_1" } as never)
        )
      );
    expect(await sends(["mthr_1"])).toBe(false);
    expect(await sends([sourceHint("slack"), "mthr_1"])).toBe(true);
    await expect(sends([undefined])).rejects.toBeDefined();
  });
});
