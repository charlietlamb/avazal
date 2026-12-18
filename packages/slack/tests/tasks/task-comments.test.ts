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

const LIST = ExternalId.make("F0EXAMPLE090");
const ITEM = ExternalId.make("Rec0EXAMPLE032");
const CHANNEL = ExternalId.make("C0EXAMPLE090");

const changesOf = (raw: unknown) =>
  historyChanges(CHANNEL, Schema.decodeUnknownSync(MessagePage)(raw).messages);

describe("list item comments", () => {
  test("address a list item's comment thread the way Slack's client does", () => {
    expect([commentChannel(LIST), commentThread(LIST, ITEM)]).toEqual([
      CHANNEL,
      ExternalId.make("F0EXAMPLE090-Rec0EXAMPLE032"),
    ]);
    expect(commentChannel(ExternalId.make("C0CBU6N0XKK"))).toBeNull();
  });

  test("keep the replies and drop Slack's hidden root message", () => {
    const thread = taskThreadOf(CHANNEL, changesOf(real), null);
    expect(thread?.rootId as string | undefined).toBe("1710000000.000100");
    expect(
      thread?.changes.flatMap((change) =>
        change._tag === "MessageUpserted" ? [change.message.id] : []
      )
    ).toEqual([ExternalId.make("1710000001.000200")]);
  });

  test("keep the files attached to a comment", () => {
    const [root, reply] = real.messages;
    const image = {
      id: "F0SHOT",
      name: "image.png",
      mimetype: "image/png",
      filetype: "png",
      url_private: "https://files.slack.com/files-pri/T0-F0SHOT/image.png",
    };
    const thread = taskThreadOf(
      CHANNEL,
      changesOf({ ...real, messages: [root, { ...reply, files: [image] }] }),
      null
    );
    const files = thread?.changes.flatMap((change) =>
      change._tag === "FileUpserted" ? [change.file.id] : []
    );
    const fileIds = thread?.changes.flatMap((change) =>
      change._tag === "MessageUpserted" ? change.message.fileIds : []
    );
    const shot = ExternalId.make("F0SHOT");
    expect([files, fileIds]).toEqual([[shot], [shot]]);
  });

  test("refuse a thread whose root isn't a list item comment root", () => {
    const [, reply] = real.messages;
    expect(
      taskThreadOf(CHANNEL, changesOf({ ...real, messages: [reply] }), null)
    ).toBeNull();
  });
});
