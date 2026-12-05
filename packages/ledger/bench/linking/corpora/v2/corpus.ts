import type { Corpus, CorpusItem, CorpusRel, CorpusSplit } from "../../corpus";
import { AVAZAL_ORG } from "../avazal/events";
import { identities } from "../avazal/identities";
import { generatedSplit, ticketTrail } from "./generated";
import { githubSplit, trailId } from "./github";
import type { Label } from "./label";
import { reviewed } from "./review";
import type { V2Split } from "./spec";

export const BLIND_MODELS = ["claude-sonnet-5-5", "gpt-6.2-sol"] as const;

const ITEM_SPLIT: Readonly<Record<V2Split, CorpusSplit>> = {
  dev: "dev",
  test: "test",
  confirm: "holdout",
};

const withImplements = (
  labels: readonly Label[],
  implementedBy: ReadonlyMap<number, readonly string[]>,
  tickets: ReturnType<typeof generatedSplit>["tickets"],
  openedAt: ReadonlyMap<number, number>
) =>
  labels.map((label): Label => {
    const number = Number(/^pr-(\d+)-opened$/u.exec(label.focal)?.[1]);
    const implemented = implementedBy.get(number) ?? [];
    if (implemented.length === 0) {
      return label;
    }
    const opened = openedAt.get(number) ?? 0;
    const late = implemented.filter((to) => (tickets.get(to)?.at ?? opened) >= opened);
    const links = [
      ...label.links,
      ...implemented.map((to) => ({ to, rel: "implements" as const })),
    ];
    return {
      ...label,
      verdict: "link",
      links,
      source: "generator",
      confidence: 0.9,
      ...(late.length > 0
        ? { status: "disputed" as const, note: `ticket created after the PR opened: ${late.join(", ")}` }
        : {}),
    };
  });

export const v2Corpus = (split: V2Split) => {
  const github = githubSplit(split);
  const openedAt = new Map(
    github.trails.map(({ pr }) => [pr.number, Date.parse(pr.createdAt)])
  );
  const generated = generatedSplit(split, openedAt);
  const labels = reviewed(
    split,
    [
      ...withImplements(github.labels, generated.implementedBy, generated.tickets, openedAt),
      ...generated.labels,
    ],
    BLIND_MODELS
  );
  const events = [...github.events, ...generated.events].toSorted(
    (a, b) =>
      a.input.occurredAt.localeCompare(b.input.occurredAt) ||
      a.input.idempotencyKey.localeCompare(b.input.idempotencyKey)
  );
  const subjectOf = new Map(
    events.map(({ input }) => [input.idempotencyKey, input.subject])
  );
  const members = new Map<string, Set<string>>();
  const join = (item: string, key: string) => {
    const set = members.get(item) ?? new Set<string>();
    set.add(key);
    members.set(item, set);
  };
  for (const { id, pr, commits, deploys } of github.trails) {
    join(id, `pr-${pr.number}-opened`);
    for (const { sha } of commits) {
      join(id, `commit-${sha}`);
    }
    pr.comments.forEach((_, index) => join(id, `pr-${pr.number}-comment-${index}`));
    for (const run of deploys) {
      join(id, `deploy-${run.id}`);
    }
  }
  for (const [subject, { trail }] of generated.tickets) {
    const key = subject.slice("linear:".length);
    join(trail === undefined ? ticketTrail(key) : trailId(trail), `linear-${key}-created`);
  }
  const workItems: CorpusItem[] = [...members].map(([id, keys]) => ({
    id,
    category: id.startsWith("v2-ticket-") ? "ticket" : "trail",
    split: ITEM_SPLIT[split],
    decoy: false,
    orgId: AVAZAL_ORG,
    events: [...keys],
    subjects: [...keys].flatMap((key) => subjectOf.get(key) ?? []),
  }));
  const itemOf = new Map(
    workItems.flatMap(({ id, subjects }) => subjects.map((s) => [s, id] as const))
  );
  const links = labels
    .filter(({ status }) => status === "gold")
    .flatMap(({ focal, links: edges }) =>
      edges.map(({ to, rel }) => {
        const workItem = itemOf.get(to);
        if (!workItem) {
          throw new Error(`v2 ${split}: gold target ${to} of ${focal} is in no work item`);
        }
        return { from: focal, to, rel, evidence: "v2", workItem };
      })
    );
  const corpus: Corpus = {
    name: `v2-${split}`,
    events,
    links,
    workItems,
    shared: [],
    ...identities(events),
  };
  return { corpus, labels };
};
