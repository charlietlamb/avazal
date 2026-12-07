import { expect, test } from "bun:test";
import { workWithin } from "../../src/api/services/work-budget";
import type { WorkView } from "../../src/schema/work-get";

const ANCHOR = "github:acme/autumn/pull/6855";
const LONG = "x".repeat(1900);

const event = (n: number, subject: string, type: string) => ({
  id: `evt_${n}`,
  subject,
  type,
  title: `${type} ${n}`,
  text: LONG,
});

const checks = (from: number, count: number) =>
  Array.from({ length: count }, (_, n) =>
    event(
      from + n,
      `github:acme/autumn/check_suite/${from + n}`,
      "github.check_suite.completed"
    )
  );

const viewOf = (events: readonly unknown[]) =>
  ({
    item: { anchor: ANCHOR },
    events,
    eventCount: events.length,
  }) as unknown as WorkView;

const idsOf = (events: WorkView["events"]): string[] =>
  events.map(({ id }) => id);

const pullRequestChain = viewOf([
  ...checks(0, 1),
  event(1, ANCHOR, "github.pull_request.opened"),
  ...checks(2, 20),
]);

test("a cut chain keeps its anchor's opening event even when a check came first", () => {
  const view = workWithin(pullRequestChain, undefined);
  const ids = idsOf(view.events);
  expect(ids.length).toBeLessThan(pullRequestChain.events.length);
  expect(ids.slice(0, 2)).toEqual(["evt_0", "evt_1"]);
  expect(ids.at(-1)).toBe("evt_21");
  expect(view.leading).toBe(2);
  expect(view.hint).toEndWith(
    "pass skip: 2 to read the earlier events in order."
  );
});

test("the omitted events sit contiguously after the leading ones", () => {
  const view = workWithin(pullRequestChain, undefined);
  const kept = new Set(idsOf(view.events));
  const all = idsOf(pullRequestChain.events);
  const omitted = all.filter((id) => !kept.has(id));
  const leading = view.leading ?? 0;
  expect(omitted).toEqual(all.slice(leading, leading + omitted.length));
});

test("a commit's checks never straddle the cut, so its row is whole", () => {
  const run = (n: number, sha: string) => ({
    ...event(
      n,
      `github:acme/autumn/check_run/${n}`,
      "github.check_run.completed"
    ),
    data: { sha },
  });
  const chain = viewOf([
    event(0, ANCHOR, "github.pull_request.opened"),
    ...Array.from({ length: 12 }, (_, n) => run(n + 1, "aaa1111")),
    ...Array.from({ length: 12 }, (_, n) => run(n + 13, "bbb2222")),
  ]);
  const view = workWithin(chain, undefined);
  const kept = view.events.slice(view.leading ?? 0);
  expect(kept.length).toBeGreaterThan(0);
  expect(
    kept.every((event) => (event.data as { sha: string }).sha === "bbb2222")
  ).toBe(true);
  const omitted = chain.events.length - view.events.length;
  expect(idsOf(view.events).slice(view.leading)).toEqual(
    idsOf(chain.events).slice((view.leading ?? 0) + omitted)
  );
});

test("a chain without an anchor event keeps only its first event before the cut", () => {
  const view = workWithin(viewOf(checks(0, 22)), undefined);
  expect(idsOf(view.events)[0]).toBe("evt_0");
  expect(view.leading).toBe(1);
});

test("a chain within budget is whole and names no gap", () => {
  const view = workWithin(
    viewOf(pullRequestChain.events.slice(0, 2)),
    undefined
  );
  expect(idsOf(view.events)).toEqual(["evt_0", "evt_1"]);
  expect(view.leading).toBeUndefined();
  expect(view.hint).toBeUndefined();
});

test("an unbudgeted read keeps every stored event with no hint", () => {
  const view = workWithin(pullRequestChain, undefined, false);
  expect(idsOf(view.events)).toEqual(idsOf(pullRequestChain.events));
  expect(view.leading).toBeUndefined();
  expect("hint" in view).toBe(false);
});

test("an unbudgeted read of a chain past the store window still names its lead", () => {
  const view = workWithin(
    { ...pullRequestChain, eventCount: 900 },
    undefined,
    false
  );
  expect(view.events).toHaveLength(pullRequestChain.events.length);
  expect(view.leading).toBe(2);
});

test("a skip page reads on in time order", () => {
  const view = workWithin(pullRequestChain, 2);
  expect(idsOf(view.events)[0]).toBe("evt_0");
  expect(view.leading).toBeUndefined();
});
