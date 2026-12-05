import type { FixtureEvent } from "../../../fixtures/fixture-event";
import type { Corpus, CorpusItem, CorpusLink, CorpusSplit } from "../../corpus";
import { AVAZAL_ORG, issueEvent, prSubject, pullRequestEvents } from "./events";
import { identities } from "./identities";
import { planSources } from "./plan";
import { loadSnapshot } from "./snapshot";
import type { Snapshot, SnapshotPullRequest } from "./snapshot-schema";
import { threadEvents } from "./thread";

export interface AvazalCorpusOptions {
  readonly threadReplies?: boolean;
}

const asItem = (
  id: string,
  category: string,
  split: CorpusSplit,
  events: readonly FixtureEvent[]
): CorpusItem => ({
  id,
  category,
  split,
  decoy: false,
  orgId: AVAZAL_ORG,
  events: events.map(({ input }) => input.idempotencyKey),
  subjects: events.map(({ input }) => input.subject),
});

export const cutOf = (snapshot: Snapshot) => {
  const created = planSources(snapshot)
    .map(({ source }) => source.createdAt)
    .toSorted();
  return created.at(Math.floor(created.length / 2)) ?? "";
};

export const corpusOf = (
  snapshot: Snapshot,
  splitOf: (createdAt: string) => CorpusSplit,
  { threadReplies = false }: AvazalCorpusOptions = {}
): Corpus => {
  const plans = planSources(snapshot);
  const sources = new Set(plans.map(({ source }) => source.number));
  const targets = new Set(
    plans.flatMap((plan) => plan.targets.map(({ number }) => number))
  );

  const owner = new Map<string, number>();
  for (const { number, commits } of snapshot.pullRequests) {
    for (const { sha } of commits) {
      owner.set(sha, Math.min(owner.get(sha) ?? number, number));
    }
  }
  const pullRequestItem = (pr: SnapshotPullRequest) =>
    pullRequestEvents(
      pr,
      pr.commits.filter(({ sha }) => owner.get(sha) === pr.number)
    );

  const events = snapshot.pullRequests.flatMap((pr) =>
    sources.has(pr.number) ? [] : pullRequestItem(pr)
  );
  const items: CorpusItem[] = [];
  const links: CorpusLink[] = [];
  for (const plan of plans) {
    const { source, targets: members, references } = plan;
    const thread = threadEvents(plan, threadReplies);
    const id = `avazal-work-${source.number}`;
    events.push(...thread);
    items.push(
      asItem(id, references[0]?.phrase ?? "see", splitOf(source.createdAt), [
        ...thread,
        ...members.flatMap(pullRequestItem),
      ])
    );
    links.push(
      ...references.map(({ to, phrase }) => ({
        from: thread[0]?.input.idempotencyKey ?? "",
        to: prSubject(to),
        rel: "refs" as const,
        evidence: phrase,
        workItem: id,
      }))
    );
  }
  for (const pr of snapshot.pullRequests) {
    if (!(sources.has(pr.number) || targets.has(pr.number))) {
      items.push(
        asItem(
          `avazal-pr-${pr.number}`,
          "singleton",
          splitOf(pr.createdAt),
          pullRequestItem(pr)
        )
      );
    }
  }
  for (const issue of snapshot.issues) {
    const event = issueEvent(issue);
    events.push(event);
    items.push(
      asItem(
        `avazal-issue-${issue.number}`,
        "singleton",
        splitOf(issue.createdAt),
        [event]
      )
    );
  }
  const ordered = events.toSorted(
    (a, b) =>
      a.input.occurredAt.localeCompare(b.input.occurredAt) ||
      a.input.idempotencyKey.localeCompare(b.input.idempotencyKey)
  );
  return {
    name: threadReplies ? "avazal-threads" : "avazal",
    events: ordered,
    links,
    workItems: items,
    shared: [],
    ...identities(AVAZAL_ORG, ordered),
  };
};

export const avazalCorpus = (options: AvazalCorpusOptions = {}): Corpus => {
  const snapshot = loadSnapshot();
  const cut = cutOf(snapshot);
  return corpusOf(
    snapshot,
    (createdAt) => (createdAt < cut ? "dev" : "test"),
    options
  );
};
