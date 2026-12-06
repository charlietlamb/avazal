import { labels } from "../corpus/corpus";
import {
  type EvalEvent,
  goldDocs,
  overlaps,
  shortOf,
  storyMeta,
} from "./corpus-view";
import type { EdgeRow } from "./harness";
import type { Predicted } from "./metrics";

const WORST = 15;
const SAMPLES = 4;

const primaryOf = (predicted: Predicted, id: string) =>
  predicted.get(id)?.[0] ?? id;

const labelOf = (id: string) => {
  const label = labels[id];
  if (label?.story) {
    return label.story;
  }
  return label?.touches.length ? `shared(${label.touches.join(",")})` : "noise";
};

const sample = (events: readonly EvalEvent[]) =>
  events
    .slice(0, SAMPLES)
    .map((event) => `${event.id}: ${shortOf(event.event, 70)}`);

const pairsOf = (count: number) => (count * (count - 1)) / 2;

export const worstStories = (
  events: readonly EvalEvent[],
  predicted: Predicted
) =>
  [
    ...Map.groupBy(
      events.filter((event) => labels[event.id]?.story),
      (event) => labels[event.id]?.story as string
    ),
  ]
    .map(([story, members]) => {
      const fragments = [
        ...Map.groupBy(members, (event) => primaryOf(predicted, event.id)),
      ].toSorted(([, a], [, b]) => b.length - a.length);
      const joined = fragments.reduce(
        (sum, [, group]) => sum + pairsOf(group.length),
        0
      );
      const meta = storyMeta.get(story);
      return {
        story,
        title: meta?.title ?? story,
        family: meta?.family ?? "",
        hardness: meta?.hardness ?? [],
        events: members.length,
        fragments: fragments.length,
        recall:
          pairsOf(members.length) === 0 ? 1 : joined / pairsOf(members.length),
        parts: fragments.map(([cluster, group]) => ({
          cluster,
          size: group.length,
          sample: sample(group),
        })),
      };
    })
    .toSorted((a, b) => a.recall - b.recall || b.fragments - a.fragments)
    .slice(0, WORST);

export const falseMerges = (
  events: readonly EvalEvent[],
  predicted: Predicted
) => {
  const clusters = new Map<string, EvalEvent[]>();
  for (const event of events) {
    for (const cluster of predicted.get(event.id) ?? []) {
      clusters.set(cluster, [...(clusters.get(cluster) ?? []), event]);
    }
  }
  return [...clusters]
    .map(([cluster, members]) => {
      let wrong = 0;
      for (const [index, left] of members.entries()) {
        for (const right of members.slice(index + 1)) {
          if (!left.gold.some((story) => right.gold.includes(story))) {
            wrong += 1;
          }
        }
      }
      const mix = [...Map.groupBy(members, (event) => labelOf(event.id))]
        .toSorted(([, a], [, b]) => b.length - a.length)
        .map(([story, group]) => ({
          story,
          title: storyMeta.get(story)?.title ?? story,
          count: group.length,
          sample: sample(group).slice(0, 2),
        }));
      return { cluster, size: members.length, wrongPairs: wrong, mix };
    })
    .filter(({ wrongPairs }) => wrongPairs > 0)
    .toSorted((a, b) => b.wrongPairs - a.wrongPairs)
    .slice(0, WORST);
};

const docTitle = (org: string, subject: string) =>
  goldDocs.get(`${org}|${subject}`)?.title ?? subject;

const storiesOf = (org: string, subject: string) =>
  goldDocs.get(`${org}|${subject}`)?.stories ?? new Set<string>();

export const suggestionEdges = (org: string, edges: readonly EdgeRow[]) => {
  const judged = edges.filter(
    ({ tier }) => tier === "inferred" || tier === "auto"
  );
  const rows = judged.map((edge) => ({
    org,
    from: edge.from,
    to: edge.to,
    rel: edge.rel,
    confidence: edge.confidence,
    correct: overlaps(storiesOf(org, edge.from), storiesOf(org, edge.to)),
    fromTitle: docTitle(org, edge.from),
    toTitle: docTitle(org, edge.to),
    fromStories: [...storiesOf(org, edge.from)],
    toStories: [...storiesOf(org, edge.to)],
  }));
  return {
    org,
    total: rows.length,
    correct: rows.filter(({ correct }) => correct).length,
    wrong: rows
      .filter(({ correct }) => !correct)
      .toSorted((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0)),
  };
};
