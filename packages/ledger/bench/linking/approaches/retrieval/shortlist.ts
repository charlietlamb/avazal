import { repoOf } from "../../../../src/links/joins";
import type { LinkInput } from "../../../../src/links/link-input";
import { cosine } from "../../../../src/links/semantic";
import { subjectKind } from "../../../../src/links/subject-kind";
import {
  type Anchor,
  anchorsOf,
  byTime,
  conversationOf,
  extractiveHyde,
  queryOf,
  timeOf,
} from "./cards";
import { cuesFor, type Graph, graphLists } from "./graph";
import { bm25, rank, rrf } from "./rank";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const SEARCH_PREFIX =
  "Represent this sentence for searching relevant passages: ";

export const comparison = { lookbackDays: 7, rrfConstant: 60 };
export const choicePoolDepth = 30;

interface Variant {
  readonly contextual?: boolean;
  readonly dense?: "small" | "base";
  readonly graphHours?: number;
  readonly hyde?: boolean;
  readonly lexical: boolean;
}

export const variants = {
  bm25: { lexical: true },
  dense: { lexical: false, dense: "small" },
  hybrid: { lexical: true, dense: "small" },
  stronger: { lexical: true, dense: "base" },
  graph: { lexical: true, dense: "small", graphHours: 24 },
  contextual: { lexical: true, dense: "small", contextual: true },
  hyde: { lexical: true, dense: "small", hyde: true },
} as const satisfies Record<string, Variant>;

export type Model = NonNullable<Variant["dense"]>;
export type Vectors = ReadonlyMap<string, Float32Array>;
type Snapshot = ReturnType<typeof snapshotOf>;

export const snapshotOf = (focal: LinkInput, visible: readonly LinkInput[]) => {
  const events = [focal, ...visible.filter(({ id }) => id !== focal.id)]
    .filter(
      (input) =>
        input.organizationId === focal.organizationId &&
        (input.seq < focal.seq || input.id === focal.id) &&
        byTime(input, focal) <= 0
    )
    .sort(byTime);
  const deploy = subjectKind(focal.subject) === "deploy";
  const repo = deploy ? repoOf(focal.subject) : undefined;
  const anchors = anchorsOf(focal, events).filter(
    ({ kind, subject, mergedAt }) => {
      if (kind !== "pr") {
        return true;
      }
      return (
        (!repo || repoOf(subject) === repo) &&
        (!deploy ||
          (mergedAt !== undefined && Date.parse(mergedAt) <= timeOf(focal)))
      );
    }
  );
  const conversation = conversationOf(focal, events);
  const query = queryOf([focal]);
  return { focal, events, anchors, conversation, query };
};

export const conversationQueries = (conversation: Snapshot["conversation"]) => [
  ...new Set(conversation.map((_, i) => queryOf(conversation.slice(0, i + 1)))),
];

export const embeddingTexts = ({ anchors, conversation, query }: Snapshot) =>
  [
    ...anchors.map(({ text }) => text),
    ...[query, ...conversationQueries(conversation)].map(
      (text) => text && SEARCH_PREFIX + text
    ),
    ...(["pr", "ticket"] as const).map((kind) =>
      extractiveHyde(conversation, kind)
    ),
  ].filter(Boolean);

const denseList = (
  query: string,
  anchors: readonly Anchor[],
  vectors: Vectors
) => {
  const vector = vectors.get(query);
  return vector
    ? rank(
        anchors.flatMap(({ subject, text }) => {
          const match = vectors.get(text);
          return match ? [[subject, cosine(vector, match)] as const] : [];
        })
      )
    : [];
};

export const shortlist = (
  snapshot: Snapshot,
  variant: Variant,
  options: {
    readonly k: number;
    readonly rrfConstant: number;
    readonly lookbackDays: number;
  },
  vectors: Vectors,
  graph: Graph = {},
  rewrite?: string
) => {
  const { focal, conversation, events, query } = snapshot;
  const at = timeOf(focal);
  const floor = at - options.lookbackDays * DAY;
  const anchors = snapshot.anchors.filter(({ last }) => last >= floor);
  const cues = cuesFor([focal], snapshot.anchors);
  const lexical = variant.lexical
    ? bm25(
        rewrite ?? query,
        new Map(anchors.map(({ subject, text }) => [subject, text]))
      )
    : [];
  const denseQuery =
    rewrite ?? (variant.contextual ? queryOf(conversation) : query);
  const dense =
    variant.dense && denseQuery
      ? denseList(SEARCH_PREFIX + denseQuery, anchors, vectors)
      : [];
  const hyde = variant.hyde
    ? (["pr", "ticket"] as const).map((kind) =>
        denseList(
          extractiveHyde(conversation, kind),
          anchors.filter((anchor) => anchor.kind === kind),
          vectors
        )
      )
    : [];
  const lists = [cues, lexical, dense, ...hyde];
  if (variant.graphHours) {
    const seeds = rrf(options.rrfConstant, lists);
    lists.push(
      ...graphLists(
        focal,
        events,
        conversation,
        anchors,
        seeds,
        variant.graphHours,
        graph
      )
    );
  }
  return rrf(options.rrfConstant, lists).slice(0, options.k);
};
