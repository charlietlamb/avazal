import { expect, test } from "bun:test";
import { toLinkInputs } from "../../linking/link-inputs";
import { truthOf } from "../../linking/truth";
import type { FixtureEvent } from "../fixture-event";
import type { HardShared, SharedKind } from "./hard-set";
import { byId, keyOf, numberOf, set } from "./hard-view";

const BASELINE_EVENTS = 4018;
const ticketKeys = /\b[A-Z]{2,5}-\d+\b/g;
const deploySubject = /^github:[^/]+\/[^/]+\/deployments\/\d+$/;
const identifier = /https?:\/\/|\b[A-Z]{2,5}-\d+\b|#\d/;
const byKey = new Map(
  set.events.map((event) => [event.input.idempotencyKey, event])
);
const sharedKeys = new Set(set.shared.flatMap(({ events }) => events));
const ofKind = (kind: SharedKind) =>
  set.shared.filter((entry) => entry.kind === kind);
const eventsOf = ({ events }: { events: readonly string[] }) =>
  events.map((key) => byKey.get(key) as FixtureEvent);
const timeOf = ({ input }: FixtureEvent) => Date.parse(input.occurredAt);
const ofItem = (id: string, type: string) =>
  eventsOf(byId.get(id) ?? { events: [] }).filter(
    ({ input }) => input.type === type
  );
const closedAt = (id: string) => {
  const done = ofItem(id, "linear.issue.updated").find(
    ({ input }) => input.data?.state === "Done"
  );
  return done ? timeOf(done) : Number.POSITIVE_INFINITY;
};
const urlOf = (id: string) =>
  `https://github.com/${(byId.get(id)?.anchors.pr ?? "").replace("github:", "")}`;
const mergeOf = (id: string) => ofItem(id, "github.pull_request.merged")[0];
const itemsBetween = (entry: HardShared, min: number, max: number) =>
  expect(entry.items.length).toBeWithin(min, max + 1);

test("default set carries about one standup per ten items, one thread per twenty and one deploy per ten", () => {
  expect(ofKind("standup").length).toBeWithin(30, 51);
  expect(ofKind("multi-thread").length).toBeWithin(14, 27);
  expect(ofKind("deploy").length).toBeWithin(30, 51);
  for (const kind of ["standup", "multi-thread", "deploy"] as const) {
    const splits = new Set(ofKind(kind).map(({ split }) => split));
    expect(splits).toEqual(new Set(["dev", "test"]));
  }
  expect(set.events.length - sharedKeys.size).toBe(BASELINE_EVENTS);
  expect(sharedKeys.size).toBe(
    set.shared.reduce((total, { events }) => total + events.length, 0)
  );
});

test("every shared event touches distinct real items of one org and split", () => {
  for (const entry of set.shared) {
    const items = entry.items.map((id) => byId.get(id));
    expect(new Set(entry.items).size).toBe(entry.items.length);
    expect(items.every((item) => item?.decoy === false)).toBe(true);
    expect(items.every((item) => item?.split === entry.split)).toBe(true);
    expect(items.every((item) => item?.orgId === entry.orgId)).toBe(true);
    expect(["dev", "test"]).toContain(entry.split);
    for (const event of eventsOf(entry)) {
      expect(event.orgId).toBe(entry.orgId);
      expect(event.input.idempotencyKey.startsWith("hard-")).toBe(true);
    }
    const actors = new Set(
      set.people
        .filter(({ orgId }) => orgId === entry.orgId)
        .map(({ personId }) => personId)
    );
    for (const { input } of eventsOf(entry)) {
      const truth = set.actors.find(({ actor }) => actor === input.actor);
      expect(actors.has(truth?.personId ?? "")).toBe(true);
    }
  }
});

test("standups are top-level engineering messages naming exactly the three tickets while one is open", () => {
  for (const entry of ofKind("standup")) {
    const [message, ...rest] = eventsOf(entry);
    expect(rest).toEqual([]);
    expect(entry.items).toHaveLength(3);
    expect(message?.input.type).toBe("slack.message.posted");
    expect(message?.input.data?.threadTs).toBeUndefined();
    expect(message?.input.data?.channel).toBe("engineering");
    expect(message?.input.subject).toBe(entry.subject);
    const named = message?.input.text?.match(ticketKeys) ?? [];
    expect(new Set(named)).toEqual(new Set(entry.items.map(keyOf)));
    expect(message?.input.text).not.toContain("http");
    const at = timeOf(message as FixtureEvent);
    for (const id of entry.items) {
      expect(at).toBeGreaterThan(
        timeOf(ofItem(id, "linear.issue.created")[0] as FixtureEvent)
      );
    }
    expect(Math.max(...entry.items.map(closedAt))).toBeGreaterThan(at);
  }
});

test("multi-item threads link two pull requests from different items and discuss ordering without identifiers", () => {
  for (const entry of ofKind("multi-thread")) {
    const [root, ...replies] = eventsOf(entry);
    itemsBetween(entry, 2, 2);
    expect(replies.length).toBeWithin(1, 4);
    expect(root?.input.subject).toBe(entry.subject);
    expect(root?.input.type).toBe("slack.message.posted");
    expect(root?.input.data?.threadTs).toBeUndefined();
    for (const id of entry.items) {
      expect(root?.input.text).toContain(urlOf(id));
    }
    const rootAt = timeOf(root as FixtureEvent);
    for (const id of entry.items) {
      const opened = ofItem(
        id,
        "github.pull_request.opened"
      )[0] as FixtureEvent;
      const merge = mergeOf(id);
      expect(rootAt).toBeGreaterThan(timeOf(opened));
      expect(merge === undefined || timeOf(merge) > rootAt).toBe(true);
    }
    let previous = rootAt;
    for (const reply of replies) {
      expect(reply.input.type).toBe("slack.message.replied");
      expect(reply.input.data?.threadTs).toBe(root?.input.data?.ts as string);
      expect(reply.input.text).not.toMatch(identifier);
      expect(timeOf(reply)).toBeGreaterThan(previous);
      previous = timeOf(reply);
    }
  }
});

test("deploys list three to five merged pull requests of one repo and carry the last merge sha", () => {
  for (const entry of ofKind("deploy")) {
    const [deploy, ...rest] = eventsOf(entry);
    expect(rest).toEqual([]);
    itemsBetween(entry, 3, 5);
    expect(deploy?.input.subject).toMatch(deploySubject);
    expect(deploy?.input.type).toContain("deploy");
    expect(deploy?.input.subject).toBe(entry.subject);
    const repo = entry.subject.split("/deployments/")[0];
    const merges = entry.items.map((id) => mergeOf(id) as FixtureEvent);
    for (const id of entry.items) {
      expect(byId.get(id)?.anchors.pr?.startsWith(`${repo}/pull/`)).toBe(true);
      const text = deploy?.input.text ?? "";
      expect(
        text.includes(urlOf(id)) || new RegExp(`#${numberOf(id)}\\b`).test(text)
      ).toBe(true);
    }
    const last = merges.reduce((a, b) => (timeOf(b) > timeOf(a) ? b : a));
    expect(deploy?.input.data?.sha).toBe(
      last.input.data?.mergeCommitSha as string
    );
    expect(timeOf(deploy as FixtureEvent)).toBeGreaterThan(timeOf(last));
  }
});

test("shared events never enter a work item and the existing events are unchanged in count", () => {
  const subjects = new Set(set.workItems.flatMap((item) => item.subjects));
  for (const entry of set.shared) {
    for (const { input } of eventsOf(entry)) {
      expect(subjects.has(input.subject)).toBe(false);
    }
  }
  const owned = set.workItems.flatMap((item) => item.events);
  expect(owned.some((key) => sharedKeys.has(key))).toBe(false);
  expect(owned).toHaveLength(BASELINE_EVENTS);
  expect(set.links.every(({ from }) => !sharedKeys.has(from))).toBe(true);
});

test("truth maps every shared message subject to its entry and keeps real membership empty for them", () => {
  const { byKey: inputs } = toLinkInputs(set.events);
  const truth = truthOf(set, inputs);
  for (const entry of set.shared) {
    for (const { input } of eventsOf(entry)) {
      expect(truth.shared.get(input.subject)).toBe(entry);
      expect(truth.itemsOf(input.subject).size).toBe(0);
      expect(truth.splitOf(input.subject)).toBe(entry.split);
    }
  }
  const real = set.workItems[0];
  expect(truth.shared.has(real?.subjects[0] ?? "")).toBe(false);
  expect(truth.splitOf(real?.subjects[0] ?? "")).toBe(real?.split);
  expect(truthOf({ ...set, shared: undefined }, inputs).shared.size).toBe(0);
});
