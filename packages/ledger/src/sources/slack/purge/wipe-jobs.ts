import { type KeyScope, parseKeyScope } from "@avazal/crypto/scopes/scope";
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
import type { WipeJob } from "../store/purge-repository";
import { SlackPurgeStore } from "../store/slack-purge-store";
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

    const wipeDelivery = (
      job: WipeJob,
      delivery: {
        readonly id: string;
        readonly key_scope: string;
        readonly message_keys: readonly string[];
        readonly payload: Uint8Array | null;
      }
    ) =>
      Effect.gen(function* () {
        const remaining = delivery.message_keys.filter(
          (other) => other !== job.key
        );
        const opened =
          delivery.payload === null
            ? Option.none()
            : yield* openPayload(job.org_id, delivery.id, delivery.payload);
        const kept = Option.flatMap(opened, (payload) =>
          Option.flatMap(decodePage(payload.body), (page) =>
            Option.map(
              Option.fromNullable(withoutMessage(page, job.key)),
              (rewritten) => ({ payload, rewritten })
            )
          )
        );
        const rewritten =
          remaining.length === 0 || Option.isNone(kept)
            ? null
            : yield* sealPayload(
                parseKeyScope(delivery.key_scope),
                job.org_id,
                delivery.id,
                {
                  ...kept.value.payload,
                  body: encodePage(kept.value.rewritten),
                }
              );
        yield* store.replacePayload(
          job.org_id,
          delivery.id,
          rewritten,
          remaining
        );
      });

    const wipeMessage = (job: WipeJob) =>
      Effect.gen(function* () {
        const events = yield* store.coveredEvents(
          job.org_id,
          job.source_id,
          job.key
        );
        yield* Effect.forEach(
          events,
          (event) =>
            sealBody(parseKeyScope(event.key_scope), job.org_id, event.id, {
              title: DELETED_TITLE,
            }).pipe(
              Effect.flatMap((body) =>
                store.replaceBody(job.org_id, event.id, body)
              )
            ),
          { discard: true }
        );
        const deliveries = yield* store.carryingDeliveries(
          job.org_id,
          job.source_id,
          job.key
        );
        yield* Effect.forEach(
          deliveries,
          (delivery) => wipeDelivery(job, delivery),
          { discard: true }
        );
      });

    const shredScopes = (job: WipeJob, channelId: string | undefined) =>
      Effect.gen(function* () {
        const scopes = yield* store.scopesOf(
          job.org_id,
          job.source_id,
          channelId
        );
        yield* Effect.forEach(
          scopes,
          (scope) =>
            Effect.zipRight(
              shredder.shred(parseKeyScope(scope) satisfies KeyScope),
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
        ? shredScopes(job, job.key)
        : store.whileUninstalled(job, shredScopes(job, undefined));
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
