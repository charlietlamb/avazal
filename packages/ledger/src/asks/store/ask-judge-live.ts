import { Listener } from "@avazal/db-client/listener";
import { Jev } from "@avazal/jev/jev";
import { type JevConfigShape, makeJev } from "@avazal/jev/jev-live";
import { JevMeter, meteredAsk } from "@avazal/jev/jev-meter";
import { FetchHttpClient } from "@effect/platform";
import { Effect, Layer, Option } from "effect";
import { holdLease } from "../../db/lease-clock";
import { LedgerDatabase } from "../../db/ledger-database";
import { IntakeLimits } from "../../intake/intake-limits";
import { LedgerJevConfig } from "../../links/judge/link-judge-live";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import { followChannel } from "../../store/tail-follower";
import { seqWrite } from "../../store/watermark";
import { verdictOf } from "../ask-batch";
import { AskConfig } from "../ask-config";
import { AskJudge } from "../ask-judge";
import { type Answers, judgeCall } from "../judge/judge-call";
import {
  ASK_JOBS_CHANNEL,
  type AskJob,
  claimAskJobs,
  settleAskJob,
} from "./ask-jobs-repository";
import { askTextOf, type Judging, judging, planIn } from "./judge-context";
import { judgeWrite } from "./judge-write";

const CLAIM_BATCH = 25;
const JUDGE_CONCURRENCY = 5;

export const AskJudgeLive = Layer.effect(
  AskJudge,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const { services } = yield* makeStoreMethods("AskJudge");
    const listener = yield* Listener;
    const ask = meteredAsk(yield* Jev, yield* JevMeter);
    const { lease, maxAttempts } = yield* IntakeLimits;
    const { threadCap } = yield* AskConfig;

    const decide = (job: AskJob, found: Judging) =>
      Effect.gen(function* () {
        const plan = yield* storeCall(() =>
          db.transaction((tx) => planIn(tx, job.orgId, found, verdictOf(true)))
        );
        const call = judgeCall(
          plan,
          found.cue.event.text ?? "",
          yield* askTextOf(db, job.orgId, plan)
        );
        const answered =
          Object.keys(call.questions).length === 0
            ? Effect.succeed(Option.some({ answers: {}, model: "" }))
            : ask(
                { account: job.orgId, meter: "asks" },
                call.questions,
                call.input
              ).pipe(
                Effect.map(({ answers, model }) =>
                  Option.some({ answers: answers as Answers, model })
                ),
                Effect.catchTag("SafeguardReached", () => Effect.succeedNone)
              );
        return { plan, found: yield* answered };
      });

    const handle = (job: AskJob, token: string) =>
      Effect.gen(function* () {
        const found = yield* judging(db, job, threadCap);
        if (Option.isNone(found)) {
          return yield* storeCall(() => settleAskJob(db, job, token, null));
        }
        const { plan, found: answers } = yield* decide(job, found.value);
        yield* storeCall(() =>
          seqWrite(
            db,
            job.orgId,
            judgeWrite({
              job,
              token,
              judging: found.value,
              plan,
              found: answers,
            })
          )
        );
      }).pipe(
        Effect.provide(services),
        Effect.catchAll((error) => Effect.logWarning("ask job failed", error)),
        Effect.catchAllDefect((defect) =>
          Effect.logWarning("ask job failed", defect)
        ),
        Effect.annotateLogs({ orgId: job.orgId, eventId: job.eventId }),
        Effect.withSpan("AskJudge.handle")
      );

    const runOnce = Effect.gen(function* () {
      const held = yield* holdLease(lease, maxAttempts);
      const jobs = yield* storeCall(() => claimAskJobs(db, CLAIM_BATCH, held));
      yield* Effect.forEach(jobs, (job) => handle(job, held.token), {
        concurrency: JUDGE_CONCURRENCY,
        discard: true,
      });
      return jobs.length;
    }).pipe(Effect.withSpan("AskJudge.runOnce"));

    const run = followChannel(
      listener,
      ASK_JOBS_CHANNEL,
      runOnce.pipe(
        Effect.repeat({ while: (claimed) => claimed === CLAIM_BATCH })
      ),
      "ask job pass failed"
    ).pipe(Effect.withSpan("AskJudge.run"));

    return AskJudge.of({ runOnce, run });
  })
);

const judgeWorkers = (config: JevConfigShape) =>
  Layer.scopedDiscard(
    Effect.flatMap(AskJudge, (judge) => Effect.forkScoped(judge.run))
  ).pipe(
    Layer.provide(AskJudgeLive),
    Layer.provide(Layer.effect(Jev, makeJev(config))),
    Layer.provide(FetchHttpClient.layer)
  );

export const AskJudgeWorkersLive = Layer.unwrapEffect(
  Effect.flatMap(LedgerJevConfig, (config) =>
    Option.match(config, {
      onNone: () => Effect.as(Effect.logInfo("ask judge off"), Layer.empty),
      onSome: (found) => Effect.succeed(judgeWorkers(found)),
    })
  )
);
