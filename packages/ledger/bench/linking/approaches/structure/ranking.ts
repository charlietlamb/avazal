import type { LinkInput } from "../../../../src/links/link-input";
import type { Card, Example, Judge } from "./cards";
import type { WorkCluster } from "./clusters";
import { evidenceOf, type Profile, profile } from "./profile";
import { eventWords } from "./signals";

const bestEvidence = (sources: readonly Profile[], target: Profile) =>
  sources
    .map((source) => evidenceOf(source, target))
    .sort((a, b) => b.score - a.score)[0];

export const rank = (
  sources: readonly Profile[],
  candidates: readonly Profile[]
) =>
  candidates
    .flatMap((member) => {
      const evidence = bestEvidence(sources, member);
      return evidence ? [{ member, ...evidence }] : [];
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.member.event.subject.localeCompare(b.member.event.subject)
    );

export const rankWork = (
  sources: readonly Profile[],
  focal: LinkInput,
  clusters: readonly WorkCluster[]
) =>
  clusters
    .flatMap((cluster) => {
      const ranked = rank(
        sources,
        cluster.members.filter(({ event }) => event.subject !== focal.subject)
      );
      const [first] = ranked;
      const support = Math.min(
        0.18,
        (rank([profile(focal)], cluster.support)[0]?.score ?? 0) * 0.3
      );
      return first
        ? [
            {
              label: first.member.event.subject,
              ranked,
              cluster,
              score: first.score + support,
            },
          ]
        : [];
    })
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));

export const pick = <E, R>(
  judge: Judge<E, R>,
  level: Card["level"],
  sources: readonly Profile[],
  candidateCards: Card["candidateCards"],
  examples: readonly Example[],
  fallback?: string,
  context?: string
) =>
  judge(
    {
      level,
      candidateCards,
      examples,
      context,
      focal: sources
        .map(({ event }) => eventWords(event).slice(0, 420))
        .join("\n"),
    },
    fallback
  );

export const candidateText = ({ event, files }: Profile) =>
  `${event.subject} (${event.type} at ${event.occurredAt}): ${eventWords(event).slice(0, 340)}; files: ${[...files].slice(0, 6).join(", ")}`;

export type RankedWork = ReturnType<typeof rankWork>[number];

export const workCard = (
  { label, cluster, ranked }: RankedWork,
  limit: number
) => ({
  label,
  text: [
    ...ranked.slice(0, limit).map(({ member }) => member),
    ...cluster.support.slice(-1),
  ]
    .map(candidateText)
    .join("\n"),
});
