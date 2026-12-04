import { Effect } from "effect";
import type { LinkJudgeShape } from "../../../../src/links/judge";
import { budgetJudge } from "./judge-budget";
import { investigate, type Lookup } from "./lookup-loop";
import { levels, middleLevels, suggestions } from "./route";
import { type Candidate, scoreCandidates, verifyCandidates } from "./score";

export type Arm = "static" | "agentic" | "cascade";

export interface LookupPolicy {
  readonly bandLow?: number;
  readonly maxLookups: number;
  readonly verify?: boolean;
}

interface Case<T extends Candidate, Observation> {
  readonly candidates: readonly T[];
  readonly lookups: Readonly<Record<string, Lookup<Observation>>>;
  readonly state: (
    observations: Readonly<Record<string, Observation>>
  ) => unknown;
}

export const runArm = <T extends Candidate, Observation>(
  arm: Arm,
  input: Case<T, Observation>,
  judge: LinkJudgeShape["decide"],
  policy?: LookupPolicy
) =>
  Effect.gen(function* () {
    const decide = budgetJudge(
      judge,
      policy && policy.maxLookups + 2 + Number(policy.verify ?? false)
    );
    const prior =
      arm === "agentic"
        ? []
        : yield* scoreCandidates(input.state({}), input.candidates, decide);
    const routed =
      arm === "cascade" ? middleLevels(prior, policy?.bandLow) : levels;
    const active = input.candidates.filter(({ level }) =>
      routed.includes(level)
    );
    if (
      arm === "static" ||
      active.length === 0 ||
      Object.keys(input.lookups).length === 0
    ) {
      const rows =
        arm === "agentic"
          ? yield* scoreCandidates(input.state({}), input.candidates, decide)
          : prior;
      return {
        rows: suggestions(rows),
        readKeys: [],
        routed: [],
        failed: false,
      };
    }

    return yield* Effect.gen(function* () {
      const observations = yield* investigate(
        input.lookups,
        decide,
        input.state,
        policy?.maxLookups
      );
      const readKeys = Object.keys(observations);
      const hasPrior = arm === "cascade";
      if (readKeys.length === 0 && hasPrior && !policy?.verify) {
        return { rows: suggestions(prior), readKeys, routed, failed: false };
      }
      const state = input.state(observations);
      const scored =
        hasPrior && readKeys.length === 0
          ? prior.filter(({ candidate }) => routed.includes(candidate.level))
          : yield* scoreCandidates(state, active, decide);
      const verified = policy?.verify
        ? yield* verifyCandidates(state, suggestions(scored), decide)
        : scored;
      const rows = [
        ...prior.filter(({ candidate }) => !routed.includes(candidate.level)),
        ...verified,
      ];
      return { rows: suggestions(rows), readKeys, routed, failed: false };
    }).pipe(
      Effect.catchTag("JudgeError", () =>
        Effect.succeed({
          rows: suggestions(prior),
          readKeys: [],
          routed,
          failed: true,
        })
      )
    );
  }).pipe(Effect.withSpan("ArenaAgentic.runArm"));
