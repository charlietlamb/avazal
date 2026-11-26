import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Either } from "effect";
import { makeTaskComments } from "../../src/provider/writes/slack-task-comments";

/* conversations.replies for a Bug tracker record, read through a Slack web session on avazal.slack.com. */
const THREAD = [
  {
    type: "message",
    subtype: "list_record_comment",
    user: "USLACKBOT",
    text: "A comment was added",
    ts: "1793618254.939639",
    thread_ts: "1793618254.939639",
    reply_count: 1,
    slack_list: { list_id: "F0CDU18FCTF", list_record_id: "Rec0CETLVD188" },
  },
  {
    type: "message",
    user: "U0CBNGCUAKY",
    text: "Avazal comment probe",
    ts: "1793618296.050289",
    thread_ts: "1793618254.939639",
  },
];

const comments = makeTaskComments({
  replies: () => Effect.die("no Slack read"),
  send: () => Effect.die("no Slack send"),
} as never);

const from = (messages: readonly unknown[]) =>
  Effect.runPromise(
    Effect.either(
      comments.taskCommentsFrom(ExternalId.make("F0CDU18FCTF"), {
        messages,
        hasMore: false,
        nextCursor: null,
      })
    )
  );

describe("taskCommentsFrom", () => {
  test("maps a thread read elsewhere without calling Slack", async () => {
    const result = await from(THREAD);
    const thread = Either.getOrThrow(result);
    expect(thread.conversationId).toBe(ExternalId.make("C0CDU18FCTF"));
    expect(thread.rootId).toBe(ExternalId.make("1793618254.939639"));
    expect(
      thread.changes.flatMap((change) =>
        change._tag === "MessageUpserted" ? [change.message.id] : []
      )
    ).toEqual([ExternalId.make("1793618296.050289")]);
  });

  test("a page without the record's comment root is refused", async () => {
    const result = await from(THREAD.slice(1));
    expect(Either.isLeft(result)).toBe(true);
  });
});

test("forwarded comment pages retain direction and cooldown metadata", async () => {
  const continuation = {
    direction: "newer" as const,
    availableAt: new Date("2026-11-23T14:00:00.000Z"),
  };
  const result = await Effect.runPromise(
    comments.taskCommentsFrom(ExternalId.make("F0CDU18FCTF"), {
      messages: THREAD,
      hasMore: true,
      nextCursor: "comments:test",
      continuation,
    })
  );
  expect(result.continuation).toEqual(continuation);
  expect(result.nextCursor).toBe("comments:test");
});
