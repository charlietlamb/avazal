import { expect, test } from "bun:test";
import { OutcomeUnknown, Rejected } from "@avazal/chat/errors";
import { AuthRevoked, Transient } from "@avazal/google-sync/errors";
import { writeRejection } from "../src/domain/write-rejection";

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
