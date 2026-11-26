import { expect, test } from "bun:test";
import { RateLimited } from "@avazal/schema/providers/errors";
import { Duration, Effect, Either, Option, Schema } from "effect";
import { readTaskCommentPage } from "../../src/provider/reads/task-comment-page";
import { MessagePage } from "../../src/schemas/responses";
import fixture from "../fixtures/list-record-comments.json";

const ROOT = fixture.messages[0].ts;
const page = Schema.decodeUnknownSync(MessagePage);
const replies = Array.from({ length: 20 }, (_, index) => ({
  ...fixture.messages[1],
  ts: `1793618296.${String(index + 1).padStart(6, "0")}`,
}));
const first = page({
  messages: [fixture.messages[0], ...replies.slice(0, 14)],
  response_metadata: { next_cursor: "second" },
});
const second = page({ messages: replies.slice(14) });

test("15-message Slack pages produce the newest comments and an older-page timestamp", async () => {
  const cursors: (string | undefined)[] = [];
  const result = await Effect.runPromise(
    readTaskCommentPage(
      (cursor) => {
        cursors.push(cursor);
        return Effect.succeed(cursor === undefined ? first : second);
      },
      ROOT,
      14
    )
  );
  expect(cursors).toEqual([undefined, "second"]);
  expect(result.messages.map((message) => message.ts)).toEqual([
    ROOT,
    ...replies.slice(-14).map((message) => message.ts),
  ]);
  expect(Option.getOrNull(result.next)).toBe(replies[6]?.ts ?? null);
});

test("a rate limit on a later page remains a retryable failure, not truncated success", async () => {
  let limited = true;
  const read = readTaskCommentPage(
    (cursor) => {
      if (cursor === undefined) {
        return Effect.succeed(first);
      }
      return limited
        ? Effect.fail(new RateLimited({ retryAfter: Duration.seconds(60) }))
        : Effect.succeed(second);
    },
    ROOT,
    14
  );
  const rejected = await Effect.runPromise(Effect.either(read));
  expect(Either.isLeft(rejected)).toBe(true);
  if (Either.isLeft(rejected)) {
    expect(rejected.left).toMatchObject({ _tag: "RateLimited" });
  }
  limited = false;
  const retried = await Effect.runPromise(read);
  expect(retried.messages).toHaveLength(15);
  expect(retried.messages.at(-1)?.ts).toBe(replies.at(-1)?.ts);
});
