import { Effect } from "effect";
import type { LinkInput } from "../../../../src/links/link-input";
import { subjectKind } from "../../../../src/links/subject-kind";
import type { LinkDecision } from "../../arena/contract";
import type { CorpusRel } from "../../corpus";
import { jointChoice, reviewExact } from "./alternatives";
import type { Judge } from "./cards";
import { exact, fullExact } from "./exact";
import { type FeedbackConfig, selectExamples } from "./feedback";
import type { Variant } from "./variants";
import { chooseWork, prepare, workTarget } from "./work";

const exactStrategies = {
  "full-exact": fullExact,
  "collective-review": reviewExact(false),
  "collective-always-review": reviewExact(true),
};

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

export const linkDecision = (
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

export const abstention = (
  focal: LinkInput,
  manifest: boolean
): LinkDecision => ({
  level: "exact",
  target: "",
  relation: relation(focal, "", manifest),
  confidence: 0,
  abstain: true,
  evidence: ["no independently supported exact target"],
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
              variant === "full-exact" ||
              variant === "collective-review" ||
              variant === "collective-always-review"
                ? exactStrategies[variant]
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
      const target = workTarget(item, focal);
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
      decisions.push(abstention(focal, manifest));
    }
    return decisions;
  });
