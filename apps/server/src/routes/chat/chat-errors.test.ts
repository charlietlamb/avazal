import { expect, test } from "bun:test";
import { Rejected } from "@avazal/chat/domain/errors";
import { ChatRejected } from "@avazal/schema/chat/api/chat";
import { HttpApiSchema } from "@effect/platform";
import { Effect, Either, Schema } from "effect";
import { answered, chatRejected } from "./chat-errors";

test("a rate limit survives the route error mapping with the existing status", async () => {
  const rejection = new Rejected({
    reason: "Slack is busy. Try again in 60s",
    retryAfterSeconds: 60,
  });
  const result = await Effect.runPromise(
    Effect.fail(rejection).pipe(answered("test.read"), Effect.either)
  );
  expect(Either.isLeft(result)).toBe(true);
  expect(result).toMatchObject({ left: { _tag: "ChatRejected" } });
  if (Either.isLeft(result) && result.left._tag === "ChatRejected") {
    expect(Schema.encodeSync(ChatRejected)(result.left)).toEqual({
      _tag: "ChatRejected",
      reason: "Slack is busy. Try again in 60s",
      retryAfterSeconds: 60,
    });
  }
  expect(HttpApiSchema.getStatusError(ChatRejected)).toBe(422);
});

test("old rejection bodies still decode without retry timing", () => {
  const body = { reason: "Slack did not respond" };
  expect(
    Schema.decodeUnknownSync(Rejected)({ ...body, _tag: "Rejected" })
      .retryAfterSeconds
  ).toBeUndefined();
  expect(
    Schema.decodeUnknownSync(ChatRejected)({ ...body, _tag: "ChatRejected" })
      .retryAfterSeconds
  ).toBeUndefined();
  expect(
    Schema.encodeSync(ChatRejected)(
      chatRejected(new Rejected({ reason: "Slack did not respond" }))
    )
  ).toEqual({
    _tag: "ChatRejected",
    reason: "Slack did not respond",
  });
});

test("authentication failures still require reconnect without retry timing", () => {
  expect(
    Schema.encodeSync(ChatRejected)(
      chatRejected(
        new Rejected({
          reason: "Reconnect Slack to keep going",
          reconnect: true,
        })
      )
    )
  ).toEqual({
    _tag: "ChatRejected",
    reason: "Reconnect Slack to keep going",
    reconnect: true,
  });
});

test("negative retry timing is rejected at the boundary", () => {
  expect(() =>
    Schema.decodeUnknownSync(ChatRejected)({
      _tag: "ChatRejected",
      reason: "Slack is busy",
      retryAfterSeconds: -1,
    })
  ).toThrow();
});
