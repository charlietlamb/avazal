import { expect, test } from "bun:test";
import { vendorSessionIn } from "@avazal/schema/agents/runs/vendor-reply";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import { messageChanges } from "../../src/mapping/history/from-history";
import { SlackMessage } from "../../src/schemas/messages/message";
import devinReply from "../fixtures/devin-session-reply.json";

const upsertOf = (raw: unknown) => {
  const change = messageChanges(
    ExternalId.make("C0000000109"),
    Schema.decodeUnknownSync(SlackMessage)(raw)
  ).find((item) => item._tag === "MessageUpserted");
  if (change?._tag !== "MessageUpserted") {
    throw new Error("no MessageUpserted");
  }
  return change.message;
};

test("Devin's real Slack reply maps to its session, threaded under the mention", () => {
  const message = upsertOf(devinReply);
  expect(message.author).toMatchObject({
    _tag: "App",
    appId: "A06A3TU8H39",
    memberId: "U0000000148",
  });
  expect(message.thread?.rootId).toBe(ExternalId.make("1794581316.041103"));
  expect(vendorSessionIn(message)).toMatchObject({
    harness: "devin",
    mirror: false,
    sessionId: "00000000000000000000000000000042",
  });
});

test("the same reply edited to drop its link maps to no session", () => {
  const message = upsertOf({
    ...devinReply,
    blocks: [],
    text: "Hello from Devin!",
  });
  expect(vendorSessionIn(message)).toBeNull();
});

test("a link only in a Slack button maps to its session", () => {
  const url =
    "https://cursor.com/agents/bc-0f2c3a1e-1234-4abc-9def-0123456789ab";
  const message = upsertOf({
    ...devinReply,
    bot_id: "B0CURSOR",
    app_id: "A0CURSOR",
    text: "Cursor is on it",
    blocks: [
      {
        type: "section",
        block_id: "s",
        text: { type: "mrkdwn", text: "Cursor is on it" },
      },
      {
        type: "actions",
        block_id: "a",
        elements: [
          {
            type: "button",
            action_id: "open",
            text: { type: "plain_text", text: "Open in Cursor" },
            url,
          },
        ],
      },
    ],
  });
  expect(vendorSessionIn(message)).toMatchObject({ harness: "cursor", url });
});
