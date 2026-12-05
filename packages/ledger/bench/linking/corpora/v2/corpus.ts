import type { Corpus, CorpusItem, CorpusSplit } from "../../corpus";
import { AVAZAL_ORG, prSubject } from "../avazal/events";
import { identities } from "../avazal/identities";
import {
  type GeneratedSplit,
  generatedSplit,
  ticketFocal,
  ticketTrail,
} from "./generated";
import { githubSplit, trailId } from "./github";
import type { GoldEdge, Label } from "./label";
import { reviewed } from "./review";
import type { V2Split } from "./spec";

const BLIND_MODELS = ["claude-sonnet-5-5", "gpt-6.2-sol"] as const;

const ITEM_SPLIT: Readonly<Record<V2Split, CorpusSplit>> = {
  dev: "dev",
  test: "test",
  confirm: "holdout",
};

const withImplements = (
  labels: readonly Label[],
  { implementedBy, tickets }: GeneratedSplit,
  openedAt: ReadonlyMap<number, number>
) => {
  const edges = new Map<string, GoldEdge[]>();
  const add = (focal: string, edge: GoldEdge) =>
    edges.set(focal, [...(edges.get(focal) ?? []), edge]);
  for (const [number, subjects] of implementedBy) {
    const opened = openedAt.get(number);
    for (const subject of subjects) {
      const created = tickets.get(subject)?.at;
      if (opened === undefined || created === undefined) {
        continue;
      }
      if (created < opened) {
        add(`pr-${number}-opened`, { to: subject, rel: "implements" });
      } else {
        add(ticketFocal(subject), { to: prSubject(number), rel: "refs" });
      }
    }
  }
  return labels.map((label): Label => {
    const extra = edges.get(label.focal) ?? [];
    return extra.length === 0
      ? label
      : {
          ...label,
          verdict: "link",
          links: [...label.links, ...extra],
          source: "generator",
          confidence: 0.9,
        };
  });
};

export const v2Corpus = (split: V2Split) => {
  const github = githubSplit(split);
  const openedAt = new Map(
    github.trails.map(({ pr }) => [pr.number, Date.parse(pr.createdAt)])
  );
  const generated = generatedSplit(split, openedAt);
  const labels = reviewed(
    split,
    withImplements(
      [...github.labels, ...generated.labels],
      generated,
      openedAt
    ),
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
    for (const index of pr.comments.keys()) {
      join(id, `pr-${pr.number}-comment-${index}`);
    }
    for (const run of deploys) {
      join(id, `deploy-${run.id}`);
    }
  }
  for (const [subject, { trail }] of generated.tickets) {
    join(
      trail === undefined ? ticketTrail(subject) : trailId(trail),
      ticketFocal(subject)
    );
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
    workItems.flatMap(({ id, subjects }) =>
      subjects.map((s) => [s, id] as const)
    )
  );
  const links = labels
    .filter(({ status }) => status === "gold")
    .flatMap(({ focal, links: edges }) =>
      edges.map(({ to, rel }) => {
        const workItem = itemOf.get(to);
        if (!workItem) {
          throw new Error(
            `v2 ${split}: gold target ${to} of ${focal} is in no work item`
          );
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
