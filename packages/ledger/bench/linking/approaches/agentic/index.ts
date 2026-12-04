import { Effect } from "effect";
import { LinkRel } from "../../../../src/links/link";
import type { LinkInput } from "../../../../src/links/link-input";
import type {
  AsOfView,
  JevClient,
  LinkApproach,
  LinkDecision,
} from "../../arena/contract";
import { asOfLookups } from "./as-of-lookups";
import { eventCard, type Observation } from "./evidence";
import { type Arm, runArm } from "./experiment";
import { shortlistOf } from "./shortlist";

const version = "1";

export const evaluate = (
  arm: Arm,
  focal: LinkInput,
  view: AsOfView,
  jev: JevClient
) =>
  Effect.suspend(() => {
    const candidates = shortlistOf(focal, view);
    const subjects = new Set(
      candidates.flatMap((candidate) => candidate.subjects)
    );
    const lookups = asOfLookups(
      view,
      subjects,
      () =>
        new Set(
          view
            .links()
            .flatMap(({ from, to }) => [
              ...(subjects.has(from) && !subjects.has(to) ? [to] : []),
              ...(subjects.has(to) && !subjects.has(from) ? [from] : []),
            ])
        )
    );
    const state = (
      observations: Readonly<Record<string, readonly Observation[]>>
    ) => ({
      focal: eventCard(focal),
      candidates: candidates.map(({ level, target, cards }) => ({
        level,
        target,
        cards,
      })),
      observations,
    });
    return runArm(arm, { candidates, lookups, state }, jev.decide).pipe(
      Effect.map(({ rows, failed, readKeys, routed }) => ({
        decisions: rows.flatMap(
          ({ candidate, relation, confidence }): LinkDecision[] =>
            LinkRel.literals.some((allowed) => allowed === relation) && relation
              ? [
                  {
                    level: candidate.level,
                    target: candidate.target,
                    relation: relation as LinkRel,
                    confidence,
                    evidence: candidate.cards
                      .map(({ id }) => id)
                      .concat(readKeys.map((key) => `lookup:${key}`)),
                  },
                ]
              : []
        ),
        failed,
        readKeys,
        routed,
      }))
    );
  });

const approach: LinkApproach = {
  name: "agentic",
  version,
  decide: (focal, view, jev) =>
    evaluate("agentic", focal, view, jev).pipe(
      Effect.map(({ decisions }) => decisions)
    ),
};

export default approach;
