import { Effect } from "effect";
import type { LinkInput } from "../../../../src/links/link-input";
import { subjectKind } from "../../../../src/links/subject-kind";
import type { LinkDecision } from "../../arena/contract";
import type { CorpusRel } from "../../corpus";
import { conflictExact, jointChoice } from "./alternatives";
import type { Card, Example, Judge } from "./cards";
import { batchClusters, onlineClusters } from "./clusters";
import { conversationOf } from "./conversation";
import { exact, fullExact } from "./exact";
import { type FeedbackConfig, selectExamples } from "./feedback";
import { anchors, type Profile, profile, visible } from "./profile";
import { pick, rankWork, workCard } from "./ranking";
import { eventWords, references } from "./signals";

export type Variant =
  | "flat"
  | "hierarchy"
  | "collective"
  | "online"
  | "feedback"
  | "full-exact"
  | "joint"
  | "collective-review";

const sharedCue =
  /\b(?:shipped|deployed|rollout|stand[ -]?up|status update|today.s notes)\b/iu;
const relation = (
  focal: LinkInput,
  target: string,
  manifest: boolean
): CorpusRel => {
  if (manifest || subjectKind(focal.subject) === "deploy") {
    return "touches";
  }
  if (subjectKind(focal.subject) === "message") {
    return "discusses";
  }
  return subjectKind(focal.subject) === "pr" && subjectKind(target) === "ticket"
    ? "implements"
    : "refs";
};

const chooseWork = <E, R>(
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

const prepare = (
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
    (variant === "collective" || variant === "collective-review") && !manifest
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

const linkDecision = (
  level: LinkDecision["level"],
  target: string,
  focal: LinkInput,
  manifest: boolean,
  evidence: readonly string[]
): LinkDecision => ({
  level,
  target,
  relation: relation(focal, target, manifest),
  confidence: 0.5,
  evidence,
});

export const decide = <E, R>(
  variant: Variant,
  focal: LinkInput,
  events: readonly LinkInput[],
  judge: Judge<E, R>,
  feedback?: FeedbackConfig
): Effect.Effect<LinkDecision[], E, R> =>
  Effect.gen(function* () {
    const { ranked, sources, manifest } = prepare(variant, focal, events);
    const selected =
      variant === "joint"
        ? yield* jointChoice(judge, sources, ranked, manifest)
        : yield* Effect.gen(function* () {
            const items = yield* chooseWork(
              ranked,
              sources,
              judge,
              variant === "feedback" && feedback
                ? selectExamples(feedback.labels, focal, feedback.budget)
                : [],
              manifest,
              variant === "flat" ? "exact" : "work"
            );
            const decideExact =
              variant === "full-exact"
                ? fullExact
                : variant === "collective-review"
                  ? conflictExact
                  : exact;
            return yield* Effect.forEach(items, (item) =>
              Effect.map(
                variant === "flat"
                  ? Effect.succeed(item.ranked.slice(0, 1))
                  : decideExact(judge, sources, item, manifest),
                (choices) => ({ item, choices })
              )
            );
          });
    const decisions: LinkDecision[] = [];
    for (const { item, choices } of selected) {
      const top = item.ranked[0];
      if (!top) {
        continue;
      }
      const target =
        item.cluster.target === focal.subject
          ? item.label
          : item.cluster.target;
      decisions.push(
        linkDecision("work", target, focal, manifest, top.evidence)
      );
      decisions.push(
        ...choices.flatMap((choice) =>
          choice
            ? [
                linkDecision(
                  "exact",
                  choice.member.event.subject,
                  focal,
                  manifest,
                  choice.evidence
                ),
              ]
            : []
        )
      );
    }
    if (!decisions.some(({ level }) => level === "exact")) {
      decisions.push({
        level: "exact",
        target: "",
        relation: relation(focal, "", manifest),
        confidence: 0,
        abstain: true,
        evidence: ["no independently supported exact target"],
      });
    }
    return decisions;
  });
