import { Duration, Effect } from "effect";
import { type JudgeDecision, LinkJudge } from "../../../../src/links/judge";
import type { LinkInput } from "../../../../src/links/link-input";
import type { LinkEmbedder } from "../../../../src/links/semantic";
import { asOfView } from "../../arena/as-of-view";
import type { LinkApproach } from "../../arena/contract";
import type { scoreArena } from "../../arena/score";
import type { Arena } from "../../arena/tiers";
import { percentile } from "../../cost";
import { repeatState, repeats } from "./meter";
import { snapshotOf } from "./shortlist";

const strictView = (arena: Arena, focal: LinkInput) =>
  asOfView(
    snapshotOf(focal, arena.world.inputs).events,
    arena.world.set.people,
    focal
  );

export type ArenaScorer = typeof scoreArena;

const judgeArm = (
  arena: Arena,
  score: ArenaScorer,
  approach: LinkApproach,
  repeat: number
) =>
  Effect.gen(function* () {
    const jev = yield* LinkJudge;
    const rows = yield* Effect.forEach(
      arena.focals,
      (focal) =>
        Effect.gen(function* () {
          const view = strictView(arena, focal);
          const calls: JudgeDecision[] = [];
          const errors: string[] = [];
          const outcome = yield* approach
            .decide(focal, view, {
              model: jev.model,
              decide: (state, questions) =>
                jev.decide(repeatState(state, repeat), questions).pipe(
                  Effect.tap((call) =>
                    Effect.sync(() => {
                      calls.push(call);
                    })
                  ),
                  Effect.tapError(({ reason }) =>
                    Effect.sync(() => {
                      errors.push(reason);
                    })
                  )
                ),
            })
            .pipe(Effect.either);
          if (outcome._tag === "Left") {
            errors.push(outcome.left.reason);
          }
          return {
            focal,
            calls,
            decisions: outcome._tag === "Right" ? outcome.right : [],
            ...(errors.length > 0 && {
              failure: [...new Set(errors)].join("; "),
            }),
          };
        }).pipe(
          Effect.timed,
          Effect.map(([time, row]) => ({ ...row, ms: Duration.toMillis(time) }))
        ),
      { concurrency: 6 }
    );
    const calls = rows.flatMap((row) => row.calls);
    const fresh = calls.filter((call) => !call.cached);
    return {
      name: approach.name,
      version: approach.version,
      score: score(arena.world, arena.familyOf, rows),
      freshUsd: fresh.reduce((sum, call) => sum + call.costUsd, 0),
      freshCallP95Ms: fresh.length
        ? percentile(
            fresh.map(({ ms }) => ms),
            0.95
          )
        : null,
      rows: rows.map(({ focal, decisions, ms, failure }) => ({
        id: focal.id,
        subject: focal.subject,
        decisions,
        ms,
        failure,
      })),
      failures: rows.flatMap(({ focal, failure }) =>
        failure ? [{ id: focal.id, failure }] : []
      ),
    };
  });

export const judgeMatrix = (
  arena: Arena,
  score: ArenaScorer,
  approaches: readonly LinkApproach[]
): Effect.Effect<unknown, never, LinkJudge | LinkEmbedder> =>
  Effect.forEach(repeats, (repeat) =>
    Effect.forEach(approaches, (approach) =>
      judgeArm(arena, score, approach, repeat)
    ).pipe(Effect.map((arms) => ({ repeat, arms })))
  ).pipe(Effect.withSpan("Retrieval.judgeMatrix"));
