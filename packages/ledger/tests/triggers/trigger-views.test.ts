import { describe, expect, test } from "bun:test";
import { INTERRUPTED } from "../../src/triggers/store/fires-repository";
import {
  GAVE_UP,
  pastMatchesOf,
  statusOf,
} from "../../src/triggers/trigger-views";

describe("statusOf", () => {
  test.each([
    ["pending", undefined, undefined, "pending", null],
    ["leased", undefined, undefined, "pending", null],
    ["done", "sent", undefined, "sent", null],
    [
      "done",
      "unknown",
      "slack:internal_error",
      "unknown",
      "slack:internal_error",
    ],
    [
      "done",
      "not_sent",
      "no_slack_connection",
      "not_sent",
      "no_slack_connection",
    ],
    ["failed", undefined, undefined, "not_sent", GAVE_UP],
    ["leased", "unknown", undefined, "pending", null],
    ["failed", "unknown", "attempts", "unknown", INTERRUPTED],
  ] as const)("%s/%s → %s", (state, outcome, reason, status, why) => {
    expect(statusOf(state, outcome, reason)).toEqual({ status, reason: why });
  });
});

const candidate = (eventId: string, workId: string, iso: string) => ({
  eventId,
  workId,
  facts: {
    type: "github.deployment.success",
    occurredAt: new Date(iso),
    tickets: [],
  },
});

describe("pastMatchesOf", () => {
  test("keeps each chain's first deploy and lists newest first", () => {
    const found = [
      candidate("evt_a", "wrk_1", "2026-12-01T10:00:00Z"),
      candidate("evt_b", "wrk_1", "2026-12-03T10:00:00Z"),
      candidate("evt_c", "wrk_2", "2026-12-02T10:00:00Z"),
    ];
    const fires = found.map(({ eventId, workId }) => ({
      eventId,
      workId,
      cause: "deployments.production",
    }));
    expect(
      pastMatchesOf(fires, found).map(({ at, eventId, workId }) => [
        at.toISOString(),
        eventId,
        workId,
      ])
    ).toEqual([
      ["2026-12-02T10:00:00.000Z", "evt_c", "wrk_2"],
      ["2026-12-01T10:00:00.000Z", "evt_a", "wrk_1"],
    ]);
  });

  test("caps at 50 matches", () => {
    const found = Array.from({ length: 60 }, (_, n) =>
      candidate(`evt_${n}`, `wrk_${n}`, "2026-12-01T10:00:00Z")
    );
    const fires = found.map(({ eventId, workId }) => ({
      eventId,
      workId,
      cause: "deployments.production",
    }));
    expect(pastMatchesOf(fires, found)).toHaveLength(50);
  });
});
