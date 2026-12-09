import { describe, expect, test } from "bun:test";
import { DateTime } from "effect";
import {
  type Pushable,
  type PushHistory,
  type PushState,
  planPushes,
} from "../../src/inbox/push/push-plan";
import { AskId } from "../../src/schema/ids";
import type { AskReason } from "../../src/schema/inbox";

const NOW = Date.parse("2026-12-08T08:00:00Z");
const MINUTE = 60_000;
const NONE: PushHistory = {
  claimed: new Set(),
  muted: new Set(),
  settling: new Set(),
};
const BEFORE_DIGEST: PushState = { now: NOW, zone: "UTC", realtimeLastHour: 0 };

const item = (
  ask: string,
  reason: AskReason = "mention",
  minutesAgo = 5
): Pushable => ({
  ask: AskId.make(`ask_${ask.padStart(26, "0")}`),
  reason,
  shownAs: "reply",
  lastAskedAt: DateTime.unsafeMake(NOW - minutesAgo * MINUTE),
});

const PADDING = /^ask_0*/;

const askOf = ({ ask }: Pushable) => ask.replace(PADDING, "");

const held = (
  items: readonly Pushable[],
  history = NONE,
  state = BEFORE_DIGEST
) => {
  const plan = planPushes(items, history, state);
  return {
    realtime: plan.realtime.map(askOf),
    digest: plan.digest?.map(askOf),
    held: plan.held.map(({ item, reason }): string[] => [askOf(item), reason]),
  };
};

describe("push plan holds", () => {
  test("a settled mention pushes in real time and nothing is held", () => {
    expect(held([item("a")])).toEqual({
      realtime: ["a"],
      digest: undefined,
      held: [],
    });
  });

  test("each realtime rule names why it held an item", () => {
    expect(
      held([item("fresh", "mention", 0), item("old", "mention", 7 * 60)]).held
    ).toEqual([
      ["fresh", "too_fresh"],
      ["old", "stale"],
    ]);
    expect(
      held([item("a")], NONE, { ...BEFORE_DIGEST, quietUntil: NOW + MINUTE })
        .held
    ).toEqual([["a", "quiet"]]);
    expect(
      held([item("a")], NONE, { ...BEFORE_DIGEST, realtimeLastHour: 3 }).held
    ).toEqual([["a", "rate_limited"]]);
  });

  test("digest-worthy items wait for the digest, then go out in it", () => {
    expect(held([item("t", "thread")]).held).toEqual([
      ["t", "awaiting_digest"],
    ]);
    expect(
      held([item("t", "thread")], NONE, {
        ...BEFORE_DIGEST,
        now: Date.parse("2026-12-08T09:30:00Z"),
      })
    ).toEqual({ realtime: [], digest: ["t"], held: [] });
  });

  test("a due digest sends eligible items without including fresh asks or pending answers", () => {
    const due = { ...BEFORE_DIGEST, now: NOW + 60 * MINUTE };
    const fresh = item("fresh", "thread", -60);
    const pending = item("pending");
    const routine = item("routine", "thread");
    const history = { ...NONE, settling: new Set([pending.ask]) };
    expect(
      held([fresh, pending, routine, item("other")], history, due)
    ).toEqual({
      realtime: ["other"],
      digest: ["routine"],
      held: [
        ["fresh", "too_fresh"],
        ["pending", "awaiting_answer"],
      ],
    });
    const later = { ...due, now: due.now + MINUTE, digestedAt: due.now };
    expect(held([fresh], NONE, later).digest).toBeUndefined();
    expect(
      held([fresh], NONE, { ...later, now: later.now + 24 * 60 * MINUTE })
        .digest
    ).toEqual(["fresh"]);
  });

  test("an answer hold alone leaves the daily digest open for a same-day retry", () => {
    const due = { ...BEFORE_DIGEST, now: NOW + 60 * MINUTE };
    const routine = item("routine", "thread");
    const history = { ...NONE, settling: new Set([routine.ask]) };
    expect(held([routine], history, due)).toEqual({
      realtime: [],
      digest: undefined,
      held: [["routine", "awaiting_answer"]],
    });
    expect(held([routine], NONE, due).digest).toEqual(["routine"]);
  });

  test("muted items stay held even in the digest; claimed items are skipped", () => {
    const history = {
      ...NONE,
      claimed: new Set([item("c").ask]),
      muted: new Set([item("m").ask]),
    };
    expect(held([item("m"), item("c")], history).held).toEqual([
      ["m", "muted"],
    ]);
    expect(
      held([item("m", "thread"), item("c")], history, {
        ...BEFORE_DIGEST,
        now: Date.parse("2026-12-08T09:30:00Z"),
      })
    ).toEqual({ realtime: [], digest: [], held: [["m", "muted"]] });
  });
});
