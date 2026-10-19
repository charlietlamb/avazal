import { expect, test } from "bun:test";
import { Effect } from "effect";
import { decodeMailJob, deduplicationId, groupOf } from "../src/domain/jobs";

test("decodes the message EventBridge Scheduler sends", () => {
  const job = Effect.runSync(
    decodeMailJob('{"_tag":"SweepStale","at":"2026-10-19T00:05:00Z"}')
  );

  expect(job).toEqual({ _tag: "SweepStale" });
  expect(groupOf(job)).toBe("schedules");
});

test("collapses starts within a minute and keeps every renewal", () => {
  const sweep = { _tag: "SweepStale" } as const;
  const renew = { _tag: "RenewWatch", accountId: "macc_a" } as never;
  const push = { _tag: "Sync", accountId: "macc_a", historyId: "7" } as never;

  expect(
    deduplicationId(sweep, 60_000) === deduplicationId(sweep, 119_999)
  ).toBe(true);
  expect(
    deduplicationId(sweep, 60_000) === deduplicationId(sweep, 120_000)
  ).toBe(false);
  expect(deduplicationId(renew, 1) === deduplicationId(renew, 2)).toBe(false);
  expect(deduplicationId(push, 1) === deduplicationId(push, 999_999)).toBe(
    true
  );
});

test("backfill pages queue apart from real-time jobs for the same mailbox", () => {
  const accountId = "macc_a" as never;
  expect([
    groupOf({ _tag: "Sync", accountId }),
    groupOf({ _tag: "HydrateMessages", accountId, messageIds: [] }),
    groupOf({ _tag: "BackfillPage", accountId, phase: "headers" }),
  ]).toEqual(["macc_a", "macc_a", "macc_a:backfill"]);
});
