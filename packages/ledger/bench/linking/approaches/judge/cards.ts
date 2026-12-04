import type { Group } from "../../../../src/links/candidates";
import type { earlierMessages } from "../../paired-context";

export type CardView = "lean" | "balanced" | "expanded" | "timeline";

export const candidateKey = (index: number) => `g1_candidate_${index + 1}`;

const clip = (value: string, max: number) => value.trim().slice(0, max);

const bounds = {
  lean: [500, 240],
  balanced: [1100, 480],
  expanded: [2200, 900],
  timeline: [350, 180],
} as const;

export const evidenceCard = (
  { source, candidates }: Group,
  view: CardView,
  questionTargets: ReadonlyMap<string, number>,
  history: ReturnType<typeof earlierMessages>
) => {
  const [sourceLimit, targetLimit] = bounds[view];
  const cards = candidates.map(({ target, mention }) => ({
    subject: target.subject,
    kind: target.kind,
    title: clip(target.title, 140),
    description: clip(target.body, targetLimit),
    ...(view === "lean"
      ? {}
      : {
          hoursSinceOpened: (source.last - target.first) / 3_600_000,
          hoursSinceMerged:
            target.mergedAt === undefined
              ? null
              : (source.last - target.mergedAt) / 3_600_000,
          sharedParticipants: [...source.people].filter((id) =>
            target.people.has(id)
          ).length,
          cue: mention ?? null,
        }),
  }));
  return {
    g1: {
      ...(view === "timeline" || view === "expanded"
        ? { history: history.slice(view === "timeline" ? -4 : -8) }
        : {}),
      source: {
        kind: source.kind,
        text: clip(source.text, sourceLimit),
      },
      candidates: Object.fromEntries(
        cards.map((card, index) => [candidateKey(index), card])
      ),
      questionTargets: Object.fromEntries(
        [...questionTargets].map(([key, index]) => [key, candidateKey(index)])
      ),
    },
  };
};
