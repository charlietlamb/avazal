import { KeyDestroyed } from "@avazal/crypto/errors";
import { parseKeyScope } from "@avazal/crypto/scopes/scope";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import {
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schedule,
  Schema,
} from "effect";
import {
  openPayload,
  sealPayload,
} from "../../../intake/store/delivery-payload";
import type { StoreUnavailable } from "../../../schema/errors";
import { sealBody } from "../../../store/event-body";
import { type StoredSlack, StoredSlackJson } from "../events/stored-slack";
import { messageKey } from "../mapping/message-mapping";
import { SlackPurgeStore } from "../store/slack-purge-store";
import type { WipeJob } from "../store/wipe-job-repository";
import { Shredder } from "./shredder";

const BATCH = 10;
const SWEEP_EVERY = Duration.seconds(30);
const DELETED_TITLE = "Deleted in Slack";

const decodePage = Schema.decodeUnknownOption(StoredSlackJson);
const encodePage = Schema.encodeSync(StoredSlackJson);
const messageTs = Schema.decodeUnknownOption(
  Schema.Struct({ ts: Schema.String })
);

export class WipeJobs extends Context.Tag("@avazal/ledger/WipeJobs")<
  WipeJobs,
  {
    readonly runOnce: Effect.Effect<number, StoreUnavailable>;
    readonly run: Effect.Effect<never, never, never>;
  }
>() {}

export const WipeJobsLive = Layer.effect(
  WipeJobs,
  Effect.gen(function* () {
    const store = yield* SlackPurgeStore;
    const shredder = yield* Shredder;
    const cipher = yield* Cipher;

    const withoutMessage = (page: StoredSlack, key: string) =>
      page.kind === "page"
        ? {
            ...page,
            messages: page.messages.filter((message) =>
              Option.match(messageTs(message), {
                onNone: () => true,
                onSome: ({ ts }) => messageKey(page.channel.id, ts) !== key,
              })
            ),
          }
        : undefined;

    const wipeDelivery = (job: WipeJob, id: string) =>
      store.rewriteDelivery(job, id, (delivery) =>
        Effect.gen(function* () {
          if (
            delivery.payload === null ||
            !delivery.message_keys.some((other) => other !== job.key)
          ) {
            return null;
          }
          const opened = yield* openPayload(
            job.org_id,
            delivery.payload_id,
            delivery.payload
          );
          if (Option.isNone(opened)) {
            return null;
          }
          const page = decodePage(opened.value.body);
          const kept = Option.flatMap(page, (value) =>
            Option.fromNullable(withoutMessage(value, job.key))
          );
          return Option.isNone(kept)
            ? null
            : yield* sealPayload(
                parseKeyScope(delivery.key_scope),
                job.org_id,
                delivery.payload_id,
                {
                  ...opened.value,
                  body: encodePage(kept.value),
                }
              );
        }).pipe(
          Effect.catchSomeDefect((defect) =>
            defect instanceof KeyDestroyed
              ? Option.some(Effect.succeed(null))
              : Option.none()
          ),
          Effect.provideService(Cipher, cipher)
        )
      );

    const wipeMessage = (job: WipeJob) =>
      Effect.gen(function* () {
        const events = yield* store.coveredEvents(job);
        yield* Effect.forEach(
          events,
          (event) =>
            sealBody(parseKeyScope(event.key_scope), job.org_id, event.id, {
              title: DELETED_TITLE,
            }).pipe(
              Effect.flatMap((body) =>
                store.replaceBody(job.org_id, event.id, body)
              ),
              Effect.catchSomeDefect((defect) =>
                defect instanceof KeyDestroyed
                  ? Option.some(Effect.void)
                  : Option.none()
              )
            ),
          { discard: true }
        );
        const deliveries = yield* store.carryingDeliveries(job);
        yield* Effect.forEach(deliveries, ({ id }) => wipeDelivery(job, id), {
          discard: true,
        });
      });

    const shredScopes = (job: WipeJob) =>
      Effect.gen(function* () {
        const scopes = yield* store.scopesOf(job);
        yield* Effect.forEach(
          scopes,
          (scope) =>
            Effect.zipRight(
              shredder.shred(parseKeyScope(scope)),
              store.clearScope(job.org_id, scope)
            ),
          { discard: true }
        );
      });

    const perform = (job: WipeJob) => {
      if (job.scope === "message") {
        return wipeMessage(job);
      }
      return job.scope === "channel"
        ? shredScopes(job)
        : store.whileUninstalled(job, shredScopes(job));
    };

    const runOnce = Effect.gen(function* () {
      const { jobs, token } = yield* store.claim(BATCH);
      yield* Effect.forEach(
        jobs,
        (job) =>
          perform(job).pipe(
            Effect.zipRight(store.finish(job, token)),
            Effect.annotateLogs({ sourceId: job.source_id, scope: job.scope })
          ),
        { discard: true }
      );
      return jobs.length;
    }).pipe(
      Effect.provideService(Cipher, cipher),
      Effect.withSpan("WipeJobs.runOnce")
    );

    const run = runOnce.pipe(
      Effect.repeat({ while: (count) => count === BATCH }),
      Effect.catchAll((error) => Effect.logWarning("wipe sweep failed", error)),
      Effect.repeat(Schedule.spaced(SWEEP_EVERY))
    ) as Effect.Effect<never>;

    return WipeJobs.of({ runOnce, run });
  })
);
