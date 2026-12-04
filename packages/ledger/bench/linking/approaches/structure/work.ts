import { Effect } from "effect";
import type { LinkInput } from "../../../../src/links/link-input";
import { subjectKind } from "../../../../src/links/subject-kind";
import type { Card, Example, Judge } from "./cards";
import { batchClusters, onlineClusters } from "./clusters";
import { conversationOf } from "./conversation";
import { anchors, type Profile, profile, visible } from "./profile";
import { pick, type RankedWork, rankWork, workCard } from "./ranking";
import { eventWords, references } from "./signals";
import type { Variant } from "./variants";

const sharedCue =
  /\b(?:shipped|deployed|rollout|stand[ -]?up|status update|today.s notes)\b/iu;

export const chooseWork = <E, R>(
  ranked: ReturnType<typeof rankWork>,
  sources: readonly Profile[],
  judge: Judge<E, R>,
  shots: readonly Example[],
  manifest: boolean,
  level: Card["level"]
) =>
  Effect.gen(function* () {
    const [first, second] = ranked;
    const explicit = ranked.filter(({ ranked: members }) =>
      members.some(({ ref }) => ref)
    );
    const seed =
      first && first.score >= 0.26 && first.score - (second?.score ?? 0) >= 0.1
        ? first.label
        : undefined;
    const shortlist = (manifest ? explicit : ranked).slice(0, 5);
    const card = (item: (typeof ranked)[number]) => workCard(item, 3);
    if (manifest) {
      const labels = yield* Effect.forEach(shortlist, (item) =>
        pick(judge, level, sources, [card(item)], shots, item.label)
      );
      return shortlist.filter(({ label }) => labels.includes(label));
    }
    if (!shortlist.length) {
      return [];
    }
    const selected = yield* pick(
      judge,
      level,
      sources,
      shortlist.map(card),
      shots,
      seed
    );
    return shortlist.filter(({ label }) => selected === label);
  });

export const workTarget = ({ cluster, label }: RankedWork, focal: LinkInput) =>
  cluster.target === focal.subject ? label : cluster.target;

export const prepare = (
  variant: Variant,
  focal: LinkInput,
  events: readonly LinkInput[]
) => {
  const history = visible(focal, events);
  const clusters =
    variant === "online" ? onlineClusters(history) : batchClusters(history);
  const cueOwners = new Map(
    clusters.flatMap(({ target, members }) =>
      members.map(({ event }) => [event.subject, target] as const)
    )
  );
  const candidates = anchors(history);
  const cues = (event: LinkInput) =>
    new Set(
      candidates.flatMap((candidate) =>
        references(event, candidate).some(({ hedged }) => !hedged)
          ? [cueOwners.get(candidate.subject) ?? candidate.subject]
          : []
      )
    );
  const manifest =
    (subjectKind(focal.subject) === "deploy" ||
      sharedCue.test(eventWords(focal))) &&
    candidates.filter((candidate) =>
      references(focal, candidate).some(({ hedged }) => !hedged)
    ).length > 1;
  const sources = (
    (variant === "collective" ||
      variant === "collective-review" ||
      variant === "collective-always-review") &&
    !manifest
      ? conversationOf(focal, history, cues)
      : [focal]
  ).map(profile);
  const work =
    variant === "flat"
      ? candidates.map((event) => ({
          target: event.subject,
          members: [profile(event)],
          support: [],
        }))
      : clusters;
  const ranked = rankWork(sources, focal, work);
  return { ranked, sources, manifest };
};
