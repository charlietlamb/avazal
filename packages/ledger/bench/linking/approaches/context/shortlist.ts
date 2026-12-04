import type { LinkInput } from "../../../../src/links/link-input";
import { findMentions, type Mention } from "../../../../src/links/mentions";
import { pullParts } from "../../../../src/links/subject-kind";
import { tokens } from "../../../../src/links/text-tokens";
import {
  type Anchor,
  anchorCards,
  focusedWorkCard,
  sourceCard,
  workCard,
} from "./cards";
import type { ContextInput } from "./context-input";
import { historyOf } from "./history";

export type Mode =
  | "plain"
  | "conversation"
  | "event-card"
  | "conversation-summary"
  | "rolling-window"
  | "work-card"
  | "focused-work-card"
  | "history";

const limit = 5;
const historicalModes = new Set<Mode>([
  "work-card",
  "focused-work-card",
  "history",
]);
const termsOf = (events: readonly LinkInput[]) =>
  new Set(
    events.flatMap((event) =>
      tokens(`${event.title} ${event.text?.slice(0, 2000) ?? ""}`)
    )
  );
const mentionsOf = (events: readonly LinkInput[]) =>
  events.flatMap((event) =>
    findMentions(
      [
        ["title", event.title],
        ["text", event.text?.slice(0, 2000) ?? ""],
      ],
      true
    )
  );
const mentionsTarget = ({ target }: Mention, { card }: Anchor) =>
  typeof target === "number"
    ? pullParts(card.subject)?.number === target
    : target.toLowerCase() === card.subject.toLowerCase();

const overlap = (query: ReadonlySet<string>, text: string) => {
  const terms = tokens(text);
  return (
    terms.filter((token) => query.has(token)).length /
    Math.sqrt(Math.max(terms.length, 1))
  );
};

const rank = <T extends { target: string; score: number; at: number }>(
  candidates: readonly T[]
) =>
  [...candidates]
    .sort(
      (a, b) =>
        b.score - a.score || b.at - a.at || a.target.localeCompare(b.target)
    )
    .slice(0, limit);

export const shortlist = (
  focal: LinkInput,
  context: readonly LinkInput[],
  input: ContextInput,
  mode: Mode
) => {
  const source = sourceCard(focal, context);
  const focalTerms = termsOf([focal]);
  const extracts = source.context.map(({ text }) => text);
  const contextTerms = new Set(extracts.flatMap(tokens));
  const focalMentions = mentionsOf([focal]);
  const contextualMentions = findMentions(
    extracts.map((text) => ["text", text]),
    true
  );
  const lexical = (title: string, body: string) =>
    2 * overlap(focalTerms, title) +
    overlap(focalTerms, body) +
    0.7 * overlap(contextTerms, `${title} ${body}`);
  const anchors = anchorCards(focal, input).map((anchor) => {
    const { card, at } = anchor;
    const target = card.subject;
    const cues = focalMentions.filter((mention) =>
      mentionsTarget(mention, anchor)
    );
    const contextCue = contextualMentions.some((mention) =>
      mentionsTarget(mention, anchor)
    );
    const cueScore = cues.some(({ kind }) => kind !== "pr-number")
      ? 5
      : Number(cues.length > 0);
    return {
      ...anchor,
      target,
      at,
      score:
        lexical(card.title, [card.text, ...card.files].join(" ")) +
        cueScore +
        2 * Number(contextCue),
      prompt: { ...card, cues, contextCue },
    };
  });
  const history = historyOf(focal, input);
  const work = [...Map.groupBy(anchors, ({ work: target }) => target)].flatMap(
    ([target, group]) => {
      const [best, ...siblings] = rank(group);
      if (!best) {
        return [];
      }
      const prior = historicalModes.has(mode) ? history(target) : undefined;
      const card =
        mode === "work-card" && prior
          ? workCard([best, ...siblings], prior.events, focal.actor)
          : undefined;
      const focused =
        mode === "focused-work-card" && prior
          ? focusedWorkCard(best, siblings, prior.events, focal.actor)
          : undefined;
      const counts =
        mode === "history" && prior && (prior.author || prior.channel)
          ? { author: prior.author, channel: prior.channel }
          : undefined;
      const messages = card
        ? [
            ...card.anchors
              .slice(1)
              .map(({ text, title, files }) =>
                [title, text, ...files].join(" ")
              ),
            ...card.recentMessages,
            ...card.files,
          ]
        : [
            ...(focused?.otherAnchors.map(({ title, files }) =>
              [title, ...files].join(" ")
            ) ?? []),
            ...(focused?.recentMessages ?? []),
          ];
      const boost = messages.reduce(
        (max, value) => Math.max(max, lexical("", value)),
        0
      );
      const historyBoost = counts
        ? Math.min(3, Math.log2(1 + 2 * counts.author + counts.channel))
        : 0;
      return [
        {
          target,
          at: best.at,
          score: best.score + boost + historyBoost,
          prompt: {
            bestAnchor: best.prompt,
            aggregation: card,
            corroboration: focused,
            pastConfirmed: counts,
          },
        },
      ];
    }
  );
  return { source, work: rank(work), exact: rank(anchors) };
};
