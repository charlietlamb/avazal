import type { LinkInput } from "../../src/links/link-input";
import { threadRootOf } from "../../src/links/structural";
import { subjectKind } from "../../src/links/subject-kind";
import type { HardActorTruth, HardShared } from "../fixtures/linking/hard-set";
import type { CorpusItem, CorpusLink, CorpusRel, CorpusSplit } from "./corpus";

export type Split = CorpusSplit;

interface LabelledLink extends CorpusLink {
  readonly cls: string;
  readonly fromSubject: string;
  readonly rel: CorpusRel;
  readonly source: string;
}

export interface Truth {
  readonly actors: ReadonlyMap<string, HardActorTruth>;
  readonly edge: (source: string, rel: string, target: string) => boolean;
  readonly items: ReadonlyMap<string, CorpusItem>;
  readonly itemsOf: (subject: string) => ReadonlySet<string>;
  readonly links: readonly LabelledLink[];
  readonly neutral?: (from: string, to: string, rel?: string) => boolean;
  readonly sameItem: (a: string, b: string) => boolean;
  readonly sameShared: (a: string, b: string) => boolean;
  readonly shared: ReadonlyMap<string, HardShared>;
  readonly splitOf: (subject: string) => Split | undefined;
  readonly touches: (a: string, b: string) => boolean;
  readonly workOnly?: (from: string) => readonly string[];
}

const none: ReadonlySet<string> = new Set();

const kindName = (subject: string) => {
  const kind = subjectKind(subject);
  return kind === "message" ? "thread" : kind;
};

const impliedRel = (cls: string): CorpusRel => {
  if (cls === "touches") {
    return "touches";
  }
  return cls.startsWith("thread→") ? "discusses" : "implements";
};

export const edgeKey = (source: string, rel: string, target: string) =>
  `${source}\n${rel}\n${target}`;

const mergeKey = (org: string, subject: string, sha: unknown) =>
  `${org}\n${subject}\n${sha}`;

const labelled = (
  link: CorpusLink,
  byKey: ReadonlyMap<string, LinkInput>,
  ships: (deploy: LinkInput, link: CorpusLink) => boolean
): LabelledLink => {
  const input = byKey.get(link.from);
  const source = input ? threadRootOf(input) : link.from;
  const cls =
    link.rel === "touches"
      ? "touches"
      : `${kindName(source)}→${kindName(link.to)}`;
  const rel = link.rel ?? impliedRel(cls);
  return {
    ...link,
    cls,
    fromSubject: input?.subject ?? link.from,
    rel: input && ships(input, link) ? "ships" : rel,
    source,
  };
};

export const truthOf = (
  set: {
    readonly actors: readonly HardActorTruth[];
    readonly links: readonly CorpusLink[];
    readonly shared?: readonly HardShared[];
    readonly workItems: readonly CorpusItem[];
  },
  byKey: ReadonlyMap<string, LinkInput>
): Truth => {
  const membership = new Map<string, Set<string>>();
  for (const item of set.workItems) {
    for (const subject of item.subjects) {
      const owners = membership.get(subject) ?? new Set<string>();
      owners.add(item.id);
      membership.set(subject, owners);
    }
  }
  const items = new Map(set.workItems.map((item) => [item.id, item]));
  const itemsOf = (subject: string) => membership.get(subject) ?? none;
  const shared = new Map<string, HardShared>();
  for (const entry of set.shared ?? []) {
    shared.set(entry.subject, entry);
    for (const key of entry.events) {
      const subject = byKey.get(key)?.subject;
      if (subject !== undefined) {
        shared.set(subject, entry);
      }
    }
  }
  const merges = new Set(
    [...byKey.values()].flatMap(({ organizationId, subject, data }) =>
      data?.mergeCommitSha
        ? [mergeKey(organizationId, subject, data.mergeCommitSha)]
        : []
    )
  );
  const links = set.links.map((link) =>
    labelled(
      link,
      byKey,
      ({ organizationId, type, data }, { to, workItem }) =>
        items.get(workItem)?.split === "dev" &&
        type.includes("deploy") &&
        merges.has(mergeKey(organizationId, to, data?.sha))
    )
  );
  const gold = new Set(
    links.map((link) => edgeKey(link.source, link.rel, link.to))
  );
  return {
    shared,
    items,
    itemsOf,
    actors: new Map(set.actors.map((actor) => [actor.actor, actor])),
    links,
    edge: (source, rel, target) => gold.has(edgeKey(source, rel, target)),
    sameItem: (a, b) => {
      const right = itemsOf(b);
      return [...itemsOf(a)].some((item) => right.has(item));
    },
    sameShared: (a, b) => {
      const entry = shared.get(a);
      return entry !== undefined && shared.get(b) === entry;
    },
    touches: (a, b) => {
      const reaches = (from: string, to: string) => {
        const items = shared.get(from)?.items ?? [];
        const owners = itemsOf(to);
        return items.some((item) => owners.has(item));
      };
      return reaches(a, b) || reaches(b, a);
    },
    splitOf: (subject) => {
      const [first] = itemsOf(subject);
      return first === undefined
        ? shared.get(subject)?.split
        : items.get(first)?.split;
    },
  };
};
