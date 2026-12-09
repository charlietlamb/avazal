import { Listener } from "@avazal/db-client/listener";
import { Jev } from "@avazal/jev/jev";
import { type JevConfigShape, makeJev } from "@avazal/jev/jev-live";
import { JevMeter, meteredAsk } from "@avazal/jev/jev-meter";
import { FetchHttpClient } from "@effect/platform";
import { Effect, Layer, Option, Runtime } from "effect";
import { holdLease } from "../../db/lease-clock";
import { LedgerDatabase } from "../../db/ledger-database";
import { IntakeLimits } from "../../intake/intake-limits";
import { LedgerJevConfig } from "../../links/judge/link-judge-live";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import { followChannel } from "../../store/tail-follower";
import { seqWrite } from "../../store/watermark";
import { AskJudge } from "../ask-judge";
import { type Answers, judgeCall } from "../judge/judge-call";
import { judgedText } from "../judge/judged-text";
import {
  ASK_JOBS_CHANNEL,
  type AskJob,
  claimAskJobs,
  settleAskJob,
} from "./ask-jobs-repository";
import { type Judging, judging } from "./judge-context";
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

    const decide = (job: AskJob, found: Judging) => {
      const call = judgeCall(
        job.questions ?? [],
        judgedText(found.cue.event),
        found.askText,
        found.recipientEngaged,
        found.channelReply
      );
      return Object.keys(call.questions).length === 0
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
    };

    const handle = (job: AskJob, token: string) =>
      Effect.gen(function* () {
        const found = yield* judging(db, job);
        if (Option.isNone(found)) {
          return yield* storeCall(() => settleAskJob(db, job, token, null));
        }
        const answers = yield* decide(job, found.value);
        const run = Runtime.runPromise(yield* Effect.runtime<never>());
        yield* storeCall(() =>
          seqWrite(
            db,
            job.orgId,
            judgeWrite({
              job,
              token,
              judging: found.value,
              found: answers,
              run: (effect) => run(Effect.provide(effect, services)),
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
      onNone: () =>
        Effect.as(
          Effect.logWarning("ask judge off: TYPESAFE_API_KEY is unset"),
          Layer.empty
        ),
      onSome: (found) => Effect.succeed(judgeWorkers(found)),
    })
  )
);
