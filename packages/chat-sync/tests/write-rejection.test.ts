import { expect, test } from "bun:test";
import { OutcomeUnknown, Rejected } from "@avazal/chat/domain/errors";
import {
  AuthRevoked,
  ProviderNotVisible,
  RateLimited,
  Transient,
} from "@avazal/schema/providers/errors";
import { Duration, Effect, Exit, Schema } from "effect";
import {
  deliveredButStale,
  writeRejection,
} from "../src/domain/write-rejection";

test("a write Slack may have run is never offered as a plain failure", () => {
  const rejection = writeRejection(
    "Slack",
    new OutcomeUnknown({ reason: "slack chat.postMessage timed out" })
  );
  expect([rejection.outcome, rejection.reconnect]).toEqual([
    "unknown",
    undefined,
  ]);
});

test("a revoked token asks for a reconnect", () => {
  const rejection = writeRejection("Slack", new AuthRevoked());
  expect([rejection.reason, rejection.reconnect, rejection.outcome]).toEqual([
    "Reconnect Slack to keep going",
    true,
    undefined,
  ]);
  expect(rejection.retryAfterSeconds).toBeUndefined();
});

test("a provider rate limit retains its structured wait", () => {
  const rejection = writeRejection(
    "Slack",
    new RateLimited({ retryAfter: Duration.seconds(60) })
  );
  expect(Schema.encodeSync(Rejected)(rejection)).toEqual({
    _tag: "Rejected",
    reason: "Slack is busy. Try again in 60s",
    retryAfterSeconds: 60,
  });
});

test("access loss stays distinct from reconnect and rate limits", () => {
  expect(
    Schema.encodeSync(Rejected)(
      writeRejection(
        "Slack",
        new ProviderNotVisible({ reason: "channel_not_found" })
      )
    )
  ).toEqual({
    _tag: "Rejected",
    reason: "Slack can no longer see this",
    code: "not_visible",
  });
});

test("a transient failure and provider rejections stay plain", () => {
  const passed = new Rejected({ reason: "This channel is archived" });
  expect(writeRejection("Slack", passed)).toBe(passed);
  const transient = writeRejection(
    "Slack",
    new Transient({ reason: "slack 503" })
  );
  expect([transient.reason, transient.outcome]).toEqual([
    "Slack did not respond",
    undefined,
  ]);
});

test("a rate limit says when to try again, in words and in seconds", () => {
  const rejection = writeRejection(
    "Slack",
    new RateLimited({ retryAfter: Duration.millis(2500) })
  );
  expect([rejection.reason, rejection.retryAfterSeconds]).toEqual([
    "Slack is busy. Try again in 3s",
    3,
  ]);
});

test("a failed follow-up after a delivered write says it was delivered", async () => {
  const exit = await Effect.runPromiseExit(
    Effect.die("database gone").pipe(deliveredButStale("Saved in Slack."))
  );
  expect(exit).toEqual(
    Exit.fail(new Rejected({ reason: "Saved in Slack.", outcome: "delivered" }))
  );
});

test("an interrupted follow-up stays interrupted", async () => {
  const exit = await Effect.runPromiseExit(
    Effect.interrupt.pipe(deliveredButStale("Saved in Slack."))
  );
  expect(Exit.isInterrupted(exit)).toBe(true);
});
