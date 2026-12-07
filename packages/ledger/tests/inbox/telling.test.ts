import { describe, expect, test } from "bun:test";
import { type Finish, tellingOf } from "../../src/inbox/finish";
import type { News } from "../../src/schema/inbox";
import { event } from "./inbox-facts";

const NEWS: Record<string, News> = {
  L: "live",
  M: "rollingOut",
  X: "wontShip",
};

const tellingAfter = (after: number, history: string) => {
  const moments = history.split(" ").map((step) => ({
    kind: step[0] ?? "",
    seq: Number(step.slice(1)),
  }));
  const of = (kinds: string) =>
    moments.filter(({ kind }) => kinds.includes(kind));
  const finishes: Finish[] = of("LMX").map(({ kind, seq }) => ({
    event: event(seq),
    news: NEWS[kind] ?? "live",
  }));
  const telling = tellingOf(
    event(after),
    finishes,
    of("R").map(({ seq }) => event(seq, "avazal.work.reopened")),
    of("T").map(({ seq }) => event(seq))
  );
  return [
    telling.finish && `${telling.finish.news}@${telling.finish.event.seq}`,
    telling.told?.seq,
    telling.reopened?.seq,
  ];
};

describe("tellingOf reads F, T and R from the chain's history after A", () => {
  test.each([
    ["a finish before A", 31, "M30", [undefined, undefined, undefined]],
    ["finished, not told", 10, "L30", ["live@30", undefined, undefined]],
    ["finished and told", 10, "L30 T40", ["live@30", 40, undefined]],
    [
      "a deploy after the merge",
      10,
      "M30 L31",
      ["live@31", undefined, undefined],
    ],
    [
      "a merge after its deploy",
      10,
      "L30 M31",
      ["live@30", undefined, undefined],
    ],
    [
      "a close after shipping",
      10,
      "L30 X32",
      ["wontShip@32", undefined, undefined],
    ],
    [
      "a merge after a close",
      10,
      "L30 X32 M33",
      ["rollingOut@33", undefined, undefined],
    ],
    ["told, then reopened", 10, "L30 T40 R45", ["live@30", 40, 45]],
    [
      "reopened before telling",
      10,
      "L30 R35",
      [undefined, undefined, undefined],
    ],
    [
      "reopened, then told",
      10,
      "L30 R35 T40",
      [undefined, undefined, undefined],
    ],
    [
      "finished again after a reopen",
      10,
      "L30 R35 X50",
      ["wontShip@50", undefined, undefined],
    ],
    [
      "a merge after a reopen",
      10,
      "L30 R35 M50",
      ["rollingOut@50", undefined, undefined],
    ],
    ["a redeploy after telling", 10, "L30 T40 L50", ["live@30", 40, undefined]],
    [
      "told, reopened, finished again",
      10,
      "L30 T40 R45 X50",
      ["wontShip@50", undefined, undefined],
    ],
    [
      "told, reopened, finished, told",
      10,
      "L30 T40 R45 X50 T55",
      ["wontShip@50", 55, undefined],
    ],
    [
      "a post before any finish",
      10,
      "T20 L30",
      ["live@30", undefined, undefined],
    ],
    [
      "a reopen before any finish",
      10,
      "R20 L30",
      ["live@30", undefined, undefined],
    ],
    [
      "reopened twice after telling",
      10,
      "L30 T40 R45 R46",
      ["live@30", 40, 45],
    ],
    [
      "a redeploy after telling a refinish",
      10,
      "L30 T40 R45 X50 T52 L55",
      ["wontShip@50", 52, undefined],
    ],
  ] as const)("%s", (_, after, history, expected) => {
    expect(tellingAfter(after, history)).toEqual([...expected]);
  });
});

describe("tellingOf orders a newest-first backfill by when things happened", () => {
  test("a post stored before the finish but sent after it tells", () => {
    const telling = tellingOf(
      event(10),
      [{ event: event(30), news: "live" }],
      [],
      [event(25, "slack.message.posted", 40)]
    );
    expect([telling.finish?.news, telling.told?.seq]).toEqual(["live", 25]);
  });

  test("a finish stored before the answer but after it in time counts", () => {
    const telling = tellingOf(
      event(50, "slack.message.posted", 20),
      [{ event: event(30), news: "live" }],
      [],
      []
    );
    expect(telling.finish?.news).toBe("live");
  });
});
