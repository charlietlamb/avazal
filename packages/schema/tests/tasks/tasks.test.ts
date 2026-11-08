import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { ConversationId, ExternalId } from "../../src/chat/ids";
import { TaskSource, taskViewKey } from "../../src/tasks/tasks";

const ref = {
  _tag: "SlackList" as const,
  conversationId: ConversationId.make("chcv_1"),
  fileId: ExternalId.make("F1"),
};

describe("task view keys", () => {
  test("keep the list key for clients that send no view", () => {
    expect(taskViewKey(ref)).toBe("slack-list:F1");
  });

  test("key each Slack view separately", () => {
    expect(taskViewKey(ref, "View1")).toBe("slack-list:F1:View1");
  });
});

describe("task sources", () => {
  test("decode sources from servers that send no views or positions", () => {
    const source = Schema.decodeUnknownSync(TaskSource)({
      ref,
      title: "Bugs",
      fields: [],
      tasks: [
        {
          id: "Rec1",
          values: {},
          createdAt: null,
          createdBy: null,
          updatedAt: null,
          comments: null,
        },
      ],
      members: [],
      link: null,
      capabilities: { create: true, comments: "native" },
    });
    expect([source.views, source.defaultView]).toEqual([[], null]);
    expect(source.tasks[0]).toMatchObject({
      position: null,
      viewPositions: {},
    });
  });
});
