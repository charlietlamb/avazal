import { Effect } from "effect";
import type { LinkJudgeShape } from "../../../../src/links/judge";
import { budgetJudge } from "./judge-budget";
import { investigate, type Lookup } from "./lookup-loop";
import { levels, middleLevels, suggestions } from "./route";
import { type Candidate, scoreCandidates } from "./score";

export type Arm = "static" | "agentic" | "cascade";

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
  judge: LinkJudgeShape["decide"]
) =>
  Effect.gen(function* () {
    const decide = budgetJudge(judge);
    const prior =
      arm === "agentic"
        ? []
        : yield* scoreCandidates(input.state({}), input.candidates, decide);
    const routed = arm === "cascade" ? middleLevels(prior) : levels;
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
        input.state
      );
      const readKeys = Object.keys(observations);
      const hasPrior = arm === "cascade";
      const rows =
        readKeys.length === 0 && hasPrior
          ? prior
          : [
              ...prior.filter(
                ({ candidate }) => !routed.includes(candidate.level)
              ),
              ...(yield* scoreCandidates(
                input.state(observations),
                active,
                decide
              )),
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
