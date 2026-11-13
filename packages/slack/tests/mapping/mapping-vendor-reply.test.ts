import { expect, test } from "bun:test";
import { vendorSessionIn } from "@avazal/schema/agents/runs/vendor-reply";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import { messageChanges } from "../../src/mapping/history/from-history";
import { SlackMessage } from "../../src/schemas/messages/message";
import devinReply from "../fixtures/devin-session-reply.json";

const upsertOf = (raw: unknown) => {
  const change = messageChanges(
    ExternalId.make("C0CBU6N0XKK"),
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
    memberId: "U0CC0KUFW3C",
  });
  expect(message.thread?.rootId).toBe(ExternalId.make("1794581316.041549"));
  expect(vendorSessionIn(message.author, message.content)).toEqual({
    harness: "devin",
    sessionId: "12d32a4bffef408092f178dae82f3a1f",
  });
});

test("the same reply edited to drop its link maps to no session", () => {
  const message = upsertOf({
    ...devinReply,
    blocks: [],
    text: "Hello from Devin!",
  });
  expect(vendorSessionIn(message.author, message.content)).toBeNull();
});
