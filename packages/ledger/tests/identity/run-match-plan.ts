import { Effect } from "effect";
import {
  type CurrentJoin,
  matchPlan,
} from "../../src/identity/match/match-plan";
import type { MatchProfile } from "../../src/identity/match/pair-score";

export const runMatchPlan = (
  profiles: readonly MatchProfile[],
  joins: readonly CurrentJoin[]
) => Effect.runPromise(matchPlan(profiles, Effect.succeed(joins)));
