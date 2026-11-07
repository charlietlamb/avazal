import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import { historyChanges } from "../../src/mapping/history/from-history";
import {
  commentChannel,
  commentThread,
  taskThreadOf,
} from "../../src/mapping/tasks/task-comments";
import { MessagePage } from "../../src/schemas/responses";
import real from "../fixtures/list-record-comments.json";

const LIST = ExternalId.make("F0CDU18FCTF");
const ITEM = ExternalId.make("Rec0CETLVD188");
const CHANNEL = ExternalId.make("C0CDU18FCTF");

const changesOf = (raw: unknown) =>
  historyChanges(CHANNEL, Schema.decodeUnknownSync(MessagePage)(raw).messages);

describe("list item comments", () => {
  test("address a list item's comment thread the way Slack's client does", () => {
    expect([commentChannel(LIST), commentThread(LIST, ITEM)]).toEqual([
      CHANNEL,
      ExternalId.make("F0CDU18FCTF-Rec0CETLVD188"),
    ]);
    expect(commentChannel(ExternalId.make("C0CBU6N0XKK"))).toBeNull();
  });

  test("keep the replies and drop Slack's hidden root message", () => {
    const thread = taskThreadOf(CHANNEL, changesOf(real), false);
    expect(thread?.rootId as string | undefined).toBe("1793618254.939639");
    expect(
      thread?.changes.flatMap((change) =>
        change._tag === "MessageUpserted" ? [change.message.id] : []
      )
    ).toEqual([ExternalId.make("1793618296.050289")]);
  });

  test("refuse a thread whose root isn't a list item comment root", () => {
    const [, reply] = real.messages;
    expect(
      taskThreadOf(CHANNEL, changesOf({ ...real, messages: [reply] }), false)
    ).toBeNull();
  });
});
