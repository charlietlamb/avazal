import { describe, expect, test } from "bun:test";
import type { LinkInput } from "../../../../src/links/link-input";
import { asOfView } from "../../arena/as-of-view";
import { type Corpus, worldOf } from "../../corpus";
import { isSlack } from "../../paired-context";
import { sourcesOf } from "../../regression-candidates";
import { avazalCorpus, cutOf } from "./corpus";
import { prSubject } from "./events";
import { loadSnapshot } from "./snapshot";
import { avazalSplitCorpus } from "./split";

const snapshot = loadSnapshot();
const prs = new Map(snapshot.pullRequests.map((pr) => [pr.number, pr]));
const cut = cutOf(snapshot);
const cutMs = Date.parse(cut);
const testSubjects = new Set([
  ...snapshot.pullRequests
    .filter(({ createdAt }) => createdAt >= cut)
    .map(({ number }) => prSubject(number)),
  ...snapshot.issues
    .filter(({ createdAt }) => createdAt >= cut)
    .map(({ number }) => `github:charlietlamb/avazal/issues/${number}`),
]);

const timeOf = ({ occurredAt }: LinkInput) => Date.parse(occurredAt);
const firstLine = (message: string) => message.split("\n")[0] ?? message;
const focalsOf = (inputs: readonly LinkInput[]) => [
  ...inputs.filter(isSlack),
  ...sourcesOf(inputs.filter((input) => !isSlack(input))),
];

const firstSeen = (inputs: readonly LinkInput[]) => {
  const first = new Map<string, number>();
  for (const input of inputs) {
    if (input.actor && !first.has(input.actor)) {
      first.set(input.actor, timeOf(input));
    }
  }
  return first;
};

const unobservableAliasViews = (
  corpus: Corpus,
  focals: readonly LinkInput[]
) => {
  const { inputs } = worldOf(corpus);
  const first = firstSeen(inputs);
  return focals.filter((focal) =>
    asOfView(inputs, corpus.people, focal).members.some(({ actorKeys }) =>
      actorKeys.some((key) => (first.get(key) ?? 0) > timeOf(focal))
    )
  ).length;
};

const lateCommitOpens = (inputs: readonly LinkInput[]) =>
  inputs.filter((input) => {
    if (input.type !== "github.pull_request.opened") {
      return false;
    }
    const { number, commits } = input.data as {
      number: number;
      commits?: readonly string[];
    };
    const all = prs.get(number)?.commits ?? [];
    const earlier = all
      .filter(({ authoredDate }) => authoredDate <= input.occurredAt)
      .map(({ message }) => firstLine(message));
    const later = all
      .filter(({ authoredDate }) => authoredDate > input.occurredAt)
      .map(({ message }) => firstLine(message));
    return (commits ?? []).some(
      (message) => later.includes(message) && !earlier.includes(message)
    );
  }).length;

const relCounts = (corpus: Corpus) =>
  Object.fromEntries(
    [...Map.groupBy(corpus.links, ({ rel }) => rel ?? "none")].map(
      ([rel, links]) => [rel, links.length]
    )
  );

describe("avazalSplitCorpus", async () => {
  const full = worldOf(avazalCorpus());
  const dev = await avazalSplitCorpus("dev");
  const test_ = await avazalSplitCorpus("test");
  const devWorld = worldOf(dev);
  const testWorld = worldOf(test_);

  test("snapshot has commits pushed after open, now excluded from open events", () => {
    const late = snapshot.pullRequests.filter(({ createdAt, commits }) =>
      commits.some(({ authoredDate }) => authoredDate > createdAt)
    );
    expect(late.length).toBeGreaterThan(0);
    expect(lateCommitOpens(full.inputs)).toBe(0);
  });

  test("dev corpus holds nothing from the test period", () => {
    expect(dev.workItems.every(({ split }) => split === "dev")).toBe(true);
    expect(devWorld.inputs.every((input) => timeOf(input) < cutMs)).toBe(true);
    for (const { input } of dev.events) {
      expect(testSubjects.has(input.subject)).toBe(false);
    }
    const devActors = new Set(devWorld.inputs.flatMap((i) => i.actor ?? []));
    expect(new Set(dev.actors.map(({ actor }) => actor))).toEqual(devActors);
    expect(new Set(dev.people.flatMap(({ actorKeys }) => actorKeys))).toEqual(
      devActors
    );
    const devSubjects = new Set(dev.events.map(({ input }) => input.subject));
    for (const link of dev.links) {
      expect(devSubjects.has(link.to)).toBe(true);
      expect(testSubjects.has(link.to)).toBe(false);
    }
  });

  test("test corpus links stay inside the test split", () => {
    const subjects = new Set(test_.events.map(({ input }) => input.subject));
    expect(test_.workItems.every(({ split }) => split === "test")).toBe(true);
    expect(testWorld.inputs.every((input) => timeOf(input) >= cutMs)).toBe(
      true
    );
    for (const link of test_.links) {
      expect(subjects.has(link.to)).toBe(true);
    }
  });

  test("no focal sees an alias not yet observable", { timeout: 60_000 }, () => {
    expect(unobservableAliasViews(dev, focalsOf(devWorld.inputs))).toBe(0);
    expect(unobservableAliasViews(test_, focalsOf(testWorld.inputs))).toBe(0);
  });

  test("no open event carries a later commit message", () => {
    expect(lateCommitOpens(devWorld.inputs)).toBe(0);
    expect(lateCommitOpens(testWorld.inputs)).toBe(0);
  });

  test("reports focal and link counts", () => {
    console.log(
      JSON.stringify({
        dev: {
          focals: focalsOf(devWorld.inputs).length,
          links: relCounts(dev),
        },
        test: {
          focals: focalsOf(testWorld.inputs).length,
          links: relCounts(test_),
        },
      })
    );
    expect(dev.links.length).toBeGreaterThan(0);
    expect(test_.links.length).toBeGreaterThan(0);
  });
});
