import { expect, test } from "bun:test";
import { Rejected } from "@avazal/chat/domain/errors";
import { ChatRejected } from "@avazal/schema/chat/api/chat";
import { HttpApiSchema } from "@effect/platform";
import { Effect, Either, Schema } from "effect";
import { answered, chatRejected } from "./chat-errors";

test("a rate limit survives the route error mapping with the existing status", async () => {
  const fields = {
    reason: "Slack is busy. Try again in 60s",
    retryAfterSeconds: 60,
    reconciliationId: "1796320000000_00000000-0000-4000-8000-000000000000",
    outcome: "unknown",
    recovery: "reconnectSlack",
  } as const;
  const rejection = new Rejected(fields);
  const result = await Effect.runPromise(
    Effect.fail(rejection).pipe(answered("test.read"), Effect.either)
  );
  expect(Either.isLeft(result)).toBe(true);
  expect(result).toMatchObject({ left: { _tag: "ChatRejected" } });
  if (Either.isLeft(result) && result.left._tag === "ChatRejected") {
    expect(Schema.encodeSync(ChatRejected)(result.left)).toEqual({
      _tag: "ChatRejected",
      ...fields,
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

test("undefined optional metadata is omitted from the mapped error", () => {
  const mapped = chatRejected(
    new Rejected({
      reason: "Slack did not respond",
      retryAfterSeconds: undefined,
      code: undefined,
      reconnect: undefined,
    })
  );
  for (const key of ["retryAfterSeconds", "code", "reconnect"]) {
    expect(Object.hasOwn(mapped, key)).toBe(false);
  }
});

test("access loss code survives mapping without retry or reconnect metadata", () => {
  expect(
    Schema.encodeSync(ChatRejected)(
      chatRejected(
        new Rejected({
          reason: "Slack can no longer see this",
          code: "not_visible",
        })
      )
    )
  ).toEqual({
    _tag: "ChatRejected",
    reason: "Slack can no longer see this",
    code: "not_visible",
  });
});

test("retry timing must be finite and nonnegative at both boundaries", () => {
  const body = { reason: "Slack is busy" };
  for (const retryAfterSeconds of [
    -1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ]) {
    expect(() =>
      Schema.decodeUnknownSync(Rejected)({
        ...body,
        _tag: "Rejected",
        retryAfterSeconds,
      })
    ).toThrow();
    expect(() =>
      Schema.decodeUnknownSync(ChatRejected)({
        ...body,
        _tag: "ChatRejected",
        retryAfterSeconds,
      })
    ).toThrow();
  }
  for (const retryAfterSeconds of [0, 0.5, 60, Number.MAX_VALUE]) {
    expect(
      Schema.decodeUnknownSync(Rejected)({
        ...body,
        _tag: "Rejected",
        retryAfterSeconds,
      }).retryAfterSeconds
    ).toBe(retryAfterSeconds);
    expect(
      Schema.decodeUnknownSync(ChatRejected)({
        ...body,
        _tag: "ChatRejected",
        retryAfterSeconds,
      }).retryAfterSeconds
    ).toBe(retryAfterSeconds);
  }
});
