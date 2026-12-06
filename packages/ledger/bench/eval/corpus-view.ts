import { corpus, labels, memberships, storyIndex } from "../corpus/corpus";
import type { CorpusEvent } from "../corpus/types";

type DocKind = "thread" | "pull request" | "ticket" | "other";

const PULL = /^github:[^/]+\/[^/]+\/pull\/\d+$/;
const ISSUE = /^github:[^/]+\/[^/]+\/issues\/\d+$/;
const WHITESPACE = /\s+/g;

const storyOrg = new Map(storyIndex.map((story) => [story.id, story.org]));
export const storyMeta = new Map(storyIndex.map((story) => [story.id, story]));

const orgOf = (event: CorpusEvent) => {
  const label = labels[event.id];
  const story = label?.story ?? label?.touches[0];
  const org = story ? storyOrg.get(story) : event.id.split("/")[1];
  if (org === undefined) {
    throw new Error(`no org for ${event.id}`);
  }
  return org;
};

const docOf = (event: CorpusEvent) =>
  event.refs.find((ref) => ref.rel === "replies_to")?.to ?? event.subject;

export const kindOf = (subject: string): DocKind => {
  if (subject.startsWith("slack:")) {
    return "thread";
  }
  if (subject.startsWith("linear:") || ISSUE.test(subject)) {
    return "ticket";
  }
  return PULL.test(subject) ? "pull request" : "other";
};

const goldSet = (id: string): readonly string[] => {
  const found = memberships(id);
  return found.length > 0 ? found : [`noise:${id}`];
};

export const shortOf = (event: CorpusEvent, max = 80) => {
  const raw =
    event.source === "slack"
      ? (event.text ?? event.title)
      : `${event.title}${event.text && event.type.includes("review") ? `: ${event.text}` : ""}`;
  const flat = raw.replace(WHITESPACE, " ").trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
};

export interface EvalEvent {
  readonly doc: string;
  readonly event: CorpusEvent;
  readonly gold: readonly string[];
  readonly id: string;
  readonly org: string;
}

export const evalEvents: readonly EvalEvent[] = corpus.map((event) => ({
  id: event.id,
  event,
  org: orgOf(event),
  doc: docOf(event),
  gold: goldSet(event.id),
}));

export const orgIds = [...new Set(evalEvents.map(({ org }) => org))];

export interface GoldDoc {
  readonly kind: DocKind;
  readonly org: string;
  readonly stories: ReadonlySet<string>;
  readonly subject: string;
  readonly title: string;
}

export const goldDocs: ReadonlyMap<string, GoldDoc> = new Map(
  [...Map.groupBy(evalEvents, ({ org, doc }) => `${org}|${doc}`)].map(
    ([key, group]) => {
      const [first] = group as [EvalEvent, ...EvalEvent[]];
      return [
        key,
        {
          subject: first.doc,
          org: first.org,
          kind: kindOf(first.doc),
          title: shortOf(first.event),
          stories: new Set(
            group.flatMap(({ id }) => memberships(id) as string[])
          ),
        },
      ];
    }
  )
);

export const overlaps = (
  left: Iterable<string>,
  right: ReadonlySet<string>
) => {
  for (const value of left) {
    if (right.has(value)) {
      return true;
    }
  }
  return false;
};
