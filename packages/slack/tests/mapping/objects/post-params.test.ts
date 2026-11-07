import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import {
  messageParams,
  postMessageForm,
  threadParams,
} from "../../../src/mapping/messages/post-params";

const mention: RichText = {
  blocks: [
    {
      _tag: "Section",
      inlines: [
        { _tag: "MemberMention", memberId: ExternalId.make("U0AUTUMN") },
        { _tag: "Text", text: " can you check this?" },
      ],
    },
  ],
};

const BLOCKS = JSON.stringify([
  {
    type: "rich_text",
    elements: [
      {
        type: "rich_text_section",
        elements: [
          { type: "user", user_id: "U0AUTUMN" },
          { type: "text", text: " can you check this?" },
        ],
      },
    ],
  },
]);

describe("post params", () => {
  test("the server sends a real user mention entity and its text fallback", () => {
    expect(messageParams(mention)).toEqual({
      text: "<@U0AUTUMN> can you check this?",
      blocks: BLOCKS,
    });
  });

  test("a session post is the same payload as a string form, keyed for de-duplication", () => {
    expect(
      postMessageForm(
        "C0CHANNEL",
        { content: mention, broadcast: false },
        "pending-1"
      )
    ).toEqual({
      channel: "C0CHANNEL",
      text: "<@U0AUTUMN> can you check this?",
      blocks: BLOCKS,
      client_msg_id: "pending-1",
    });
  });

  test("thread replies carry the root and only broadcast when asked", () => {
    const reply = {
      content: mention,
      threadRootId: ExternalId.make("1700000000.000100"),
      broadcast: true,
    };
    expect(threadParams(reply)).toEqual({
      thread_ts: "1700000000.000100",
      reply_broadcast: true,
    });
    expect(postMessageForm("C0CHANNEL", reply, "pending-2")).toMatchObject({
      thread_ts: "1700000000.000100",
      reply_broadcast: "true",
    });
    expect(
      postMessageForm(
        "C0CHANNEL",
        { content: mention, broadcast: true },
        "pending-3"
      )
    ).not.toHaveProperty("reply_broadcast");
  });

  test("an empty message has no blocks", () => {
    expect(messageParams({ blocks: [] })).toEqual({
      text: "",
      blocks: undefined,
    });
  });
});
