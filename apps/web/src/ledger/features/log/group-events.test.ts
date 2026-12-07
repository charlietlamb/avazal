import { expect, test } from "bun:test";
import type { EventChain, EventView } from "@/ledger/api/contract/event";
import {
  groupByChain,
  groupEvents,
  itemKey,
  type LogItem,
  navEvents,
  openRuns,
} from "@/ledger/features/log/group-events";

const chain = (id: string): EventChain => ({
  id,
  key: id.toUpperCase(),
  title: `Chain ${id}`,
  state: "in_review",
});

const event = (id: string, chainId?: string) =>
  ({
    id,
    title: id,
    ...(chainId === undefined ? {} : { chain: chain(chainId) }),
  }) as unknown as EventView;

const check = (id: string, sha: string, conclusion = "success") =>
  ({
    id,
    sourceId: "src_github",
    type: "github.check_suite.completed",
    actor: "github:user:charlie",
    title: `Checks ${conclusion} on ${sha}`,
    occurredAt: "2026-12-07T16:09:00.000Z",
    chain: chain("wrk_a"),
    data: { sha, conclusion },
  }) as unknown as EventView;

const pushed = (id: string) =>
  ({
    ...check(id, "a"),
    type: "github.commit.pushed",
    title: "skills: add /release",
  }) as unknown as EventView;

const shape = (items: readonly LogItem[]) =>
  items.flatMap((item) => {
    if (item.kind === "event") {
      return [item.member ? `  ${item.event.id}` : item.event.id];
    }
    if (item.kind === "run") {
      return [
        `${item.open ? "open" : "run"}(${item.events.map(({ id }) => id).join(",")})`,
      ];
    }
    return [];
  });

const spam = [
  check("c1", "02f29da"),
  check("c2", "02f29da", "skipped"),
  check("c3", "02f29da", "failure"),
  check("c4", "e088093"),
  check("c5", "02f29da"),
  pushed("p1"),
  check("c6", "02f29da"),
  check("c7", "02f29da"),
];

test("folds consecutive checks on one commit whatever their outcome", () => {
  expect(shape(groupEvents(spam))).toEqual([
    "run(c1,c2,c3)",
    "c4",
    "c5",
    "p1",
    "run(c6,c7)",
  ]);
});

test("never folds across days", () => {
  const nextDay = {
    ...check("c8", "02f29da"),
    occurredAt: "2026-12-06T16:09:00.000Z",
  } as EventView;
  expect(shape(groupEvents([check("c7", "02f29da"), nextDay]))).toEqual([
    "c7",
    "c8",
  ]);
});

test("an open run keeps its header and lists its events beneath it", () => {
  const items = openRuns(groupEvents(spam), (run) =>
    run.some(({ id }) => id === spam[1]?.id)
  );
  expect(shape(items)).toEqual([
    "open(c1,c2,c3)",
    "  c1",
    "  c2",
    "  c3",
    "c4",
    "c5",
    "p1",
    "run(c6,c7)",
  ]);
});

test("the pane steps over a closed run as one row, showing the open event", () => {
  const items = groupEvents(spam);
  const ids = (rows: readonly LogItem[], openId?: string): string[] =>
    navEvents(rows, openId).map(({ id }) => id);
  expect(ids(items)).toEqual(["c1", "c4", "c5", "p1", "c6"]);
  expect(ids(items, "c7")).toEqual(["c1", "c4", "c5", "p1", "c7"]);
  expect(ids(openRuns(items, () => true))).toEqual([
    "c1",
    "c2",
    "c3",
    "c4",
    "c5",
    "p1",
    "c6",
    "c7",
  ]);
});

test("a production deploy's start and result fold into one row at its result", () => {
  const deploy = (id: string, type: string) =>
    ({
      ...check(id, "a"),
      type: `slack.deployment.${type}`,
      actor: "slack:bot:T1:BDEPLOY",
      subject: "slack-deploy:CSHIP:1764000000.000100",
    }) as unknown as EventView;
  expect(
    shape(
      groupEvents([
        deploy("d2", "succeeded"),
        pushed("p1"),
        deploy("d1", "started"),
      ])
    )
  ).toEqual(["run(d2,d1)", "p1"]);
});

test("groups events under their chain by most recent event, unchained last", () => {
  const items = groupByChain([
    event("evt_1"),
    event("evt_2", "wrk_b"),
    event("evt_3", "wrk_a"),
    event("evt_4", "wrk_b"),
  ]);
  expect(items.map(itemKey)).toEqual([
    "chain:wrk_b",
    "evt_2",
    "evt_4",
    "chain:wrk_a",
    "evt_3",
    "chain:",
    "evt_1",
  ]);
  expect(
    items.flatMap((item) => (item.kind === "chain" ? [item.count] : []))
  ).toEqual([2, 1, 1]);
});
