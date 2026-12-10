import { describe, expect, test } from "bun:test";
import { DateTime } from "effect";
import {
  type Pushable,
  type PushHistory,
  planPushes,
} from "../../src/inbox/push/push-plan";
import { AskId } from "../../src/schema/ids";

const NOW = Date.parse("2026-12-08T08:00:00Z");
const MINUTE = 60_000;
const NONE: PushHistory = {
  claimed: new Set(),
  muted: new Set(),
  own: new Set(),
  settling: new Set(),
};

const item = (
  ask: string,
  minutesAgo = 5,
  source: Pushable["place"]["source"] = "github"
): Pushable => ({
  ask: AskId.make(`ask_${ask.padStart(26, "0")}`),
  lastAskedAt: DateTime.unsafeMake(NOW - minutesAgo * MINUTE),
  place: { source, name: "acme/app" },
});

const PADDING = /^ask_0*/;

const askOf = ({ ask }: Pushable) => ask.replace(PADDING, "");

const plan = (items: readonly Pushable[], history = NONE, quietUntil = 0) => {
  const { held, send } = planPushes(items, history, { now: NOW, quietUntil });
  return {
    send: send.map(askOf),
    held: held.map(({ item, reason }): string[] => [askOf(item), reason]),
  };
};

describe("push plan", () => {
  test("every settled item is sent, however old", () => {
    expect(plan([item("a"), item("old", 7 * 60)])).toEqual({
      send: ["a", "old"],
      held: [],
    });
  });

  test("each hold names why it held an item", () => {
    const history = {
      ...NONE,
      muted: new Set([item("m").ask]),
      settling: new Set([item("s").ask]),
    };
    expect(
      plan([item("fresh", 0), item("m"), item("s"), item("a")], history)
    ).toEqual({
      send: ["a"],
      held: [
        ["fresh", "too_fresh"],
        ["m", "muted"],
        ["s", "awaiting_answer"],
      ],
    });
    expect(plan([item("a")], NONE, NOW + MINUTE).held).toEqual([
      ["a", "quiet"],
    ]);
  });

  test("Slack asks are held because Slack already notified the addressee", () => {
    expect(
      plan([item("slack", 5, "slack"), item("fresh", 0, "slack"), item("a")])
    ).toEqual({
      send: ["a"],
      held: [
        ["slack", "slack_already_notified"],
        ["fresh", "slack_already_notified"],
      ],
    });
  });

  test("asks on your own work are held because nobody is asking you", () => {
    expect(
      plan([item("mine"), item("review")], {
        ...NONE,
        own: new Set([item("mine").ask]),
      })
    ).toEqual({ send: ["review"], held: [["mine", "own_work"]] });
  });

  test("claimed items are skipped", () => {
    expect(
      plan([item("c"), item("a")], {
        ...NONE,
        claimed: new Set([item("c").ask]),
      })
    ).toEqual({ send: ["a"], held: [] });
  });
});
