import { expect, test } from "bun:test";
import {
  ConversationRefused,
  OutcomeUnknown,
  Rejected,
} from "@avazal/chat/domain/errors";
import { AuthRevoked, Transient } from "@avazal/schema/providers/errors";
import { Effect, Exit } from "effect";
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

test("a conversation refusal from a write readback stays a plain rejection", () => {
  const refused = writeRejection(
    "Slack",
    new ConversationRefused({
      reason: "slack conversations.info channel_not_found",
    })
  );
  expect([refused.reason, refused.outcome]).toEqual([
    "Slack did not respond",
    undefined,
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
