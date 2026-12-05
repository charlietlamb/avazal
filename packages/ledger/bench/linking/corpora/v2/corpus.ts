import { findMentions } from "../../../../src/links/mentions";
import type { FixtureEvent } from "../../../fixtures/fixture-event";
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
const PR_OPENED = /^pr-\d+-opened$/u;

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

const withTicketMentions = (
  labels: readonly Label[],
  byKey: ReadonlyMap<string, FixtureEvent["input"]>,
  tickets: GeneratedSplit["tickets"]
) =>
  labels.map((label): Label => {
    const input = byKey.get(label.focal);
    if (label.source !== "structural" || !input) {
      return label;
    }
    const time = Date.parse(input.occurredAt);
    const keysIn = (text: string) =>
      new Set(
        findMentions([["text", text]], false).flatMap(({ target }) =>
          typeof target === "string" &&
          (tickets.get(target)?.at ?? time) < time &&
          !label.links.some(({ to }) => to === target)
            ? [target]
            : []
        )
      );
    const inTitle = PR_OPENED.test(label.focal)
      ? keysIn(input.title ?? "")
      : new Set<string>();
    const extra = [...keysIn(`${input.title ?? ""}\n${input.text ?? ""}`)].map(
      (to): GoldEdge => ({ to, rel: inTitle.has(to) ? "implements" : "refs" })
    );
    return extra.length === 0
      ? label
      : { ...label, verdict: "link", links: [...label.links, ...extra] };
  });

const assertAsOf = (
  split: V2Split,
  labels: readonly Label[],
  visibleBefore: (target: string, focal: string) => boolean
) => {
  for (const { focal, verdict, links, status } of labels) {
    if (status === "invalid") {
      continue;
    }
    const late = links.filter(({ to }) => !visibleBefore(to, focal));
    if ((verdict === "link") !== links.length > 0 || late.length > 0) {
      throw new Error(
        `v2 ${split}: gold for ${focal} is not as-of (${verdict}, late: ${late.map(({ to }) => to).join(", ")})`
      );
    }
  }
};

export const v2Corpus = (split: V2Split) => {
  const github = githubSplit(split);
  const openedAt = new Map(
    github.trails.map(({ pr }) => [pr.number, Date.parse(pr.createdAt)])
  );
  const generated = generatedSplit(split, openedAt);
  const events = [...github.events, ...generated.events].toSorted(
    (a, b) =>
      a.input.occurredAt.localeCompare(b.input.occurredAt) ||
      a.input.idempotencyKey.localeCompare(b.input.idempotencyKey)
  );
  const byKey = new Map(
    events.map(({ input }) => [input.idempotencyKey, input])
  );
  const firstSeen = new Map<string, number>();
  for (const { input } of events) {
    if (!firstSeen.has(input.subject)) {
      firstSeen.set(input.subject, Date.parse(input.occurredAt));
    }
  }
  const visibleBefore = (target: string, focal: string) => {
    const shown = firstSeen.get(target);
    const at = byKey.get(focal)?.occurredAt;
    return shown !== undefined && at !== undefined && shown < Date.parse(at);
  };
  const labels = reviewed(
    split,
    withTicketMentions(
      withImplements(
        [...github.labels, ...generated.labels],
        generated,
        openedAt
      ),
      byKey,
      generated.tickets
    ),
    BLIND_MODELS,
    visibleBefore
  );
  assertAsOf(split, labels, visibleBefore);
  const subjectOf = new Map(
    events.map(({ input }) => [input.idempotencyKey, input.subject])
  );
  const members = new Map<string, Set<string>>();
  const join = (item: string, key: string) => {
    const set = members.get(item) ?? new Set<string>();
    set.add(key);
    members.set(item, set);
  };
  for (const { id, pr, commits, deploys, reviews } of github.trails) {
    for (const review of reviews) {
      join(id, `pr-${pr.number}-review-${review.id}`);
    }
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
    events: [...keys].filter((key) => subjectOf.has(key)),
    subjects: [...keys].flatMap((key) => subjectOf.get(key) ?? []),
  }));
  const itemOf = new Map(
    workItems.flatMap(({ id, subjects }) =>
      subjects.map((s) => [s, id] as const)
    )
  );
  const links = labels
    .filter(({ status }) => status !== "invalid")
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
