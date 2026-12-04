import type { LinkInput } from "../../../../src/links/link-input";
import { threadRootOf } from "../../../../src/links/structural";
import { partition, type SignedEdge } from "./partition";
import { eventWords, overlap, timestamp, tokens } from "./signals";

const pivot =
  /^\s*(?:different (?:issue|topic|bug)|unrelated|separately|switching topics)\b/iu;
const window = 12;

export const conversationOf = (
  focal: LinkInput,
  past: readonly LinkInput[],
  cues: (event: LinkInput) => ReadonlySet<string>
): readonly LinkInput[] => {
  if (!focal.subject.startsWith("slack:")) {
    return [focal];
  }
  const root = threadRootOf(focal);
  const history = past
    .filter((event) => threadRootOf(event) === root)
    .sort((a, b) => timestamp(a) - timestamp(b) || a.seq - b.seq);
  const events = [
    ...new Map(
      [history[0], ...history.slice(-window + 1), focal].flatMap((event) =>
        event ? [[event.subject, event] as const] : []
      )
    ).values(),
  ];
  const context = events.map((event) => ({
    event,
    cues: cues(event),
    tokens: tokens(eventWords(event)),
  }));
  const edges: SignedEdge[] = [];
  for (const [i, a] of context.entries()) {
    for (const [j, b] of context.entries()) {
      if (j <= i) {
        continue;
      }
      const topicBoundary = context
        .slice(i + 1, j + 1)
        .some(({ event }) => pivot.test(event.text ?? ""));
      const disjoint =
        a.cues.size > 0 &&
        b.cues.size > 0 &&
        ![...a.cues].some((cue) => b.cues.has(cue));
      const { similarity } = overlap(a.tokens, b.tokens);
      edges.push({
        left: a.event.subject,
        right: b.event.subject,
        weight:
          topicBoundary || disjoint
            ? Number.NEGATIVE_INFINITY
            : similarity + (i + 1 === j ? 0.4 : -0.1),
      });
    }
  }
  const component = new Set(
    partition(
      events.map((event) => event.subject),
      edges
    ).get(focal.subject)
  );
  return events.filter((event) => component.has(event.subject));
};
