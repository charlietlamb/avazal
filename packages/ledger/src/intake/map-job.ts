import { Listener } from "@avazal/db-client/listener";
import {
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Queue,
  Schedule,
  Schema,
} from "effect";
import type { StoreUnavailable } from "../schema/errors";
import { GITHUB_APP_KIND } from "../sources/github/install/github-connections";
import { gmailAdapter } from "../sources/gmail/gmail-adapter";
import { GMAIL_KIND } from "../sources/gmail/gmail-connections";
import { LINEAR_APP_KIND } from "../sources/linear/install/linear-connections";
import { linearAdapter } from "../sources/linear/linear-adapter";
import type { SourceAdapterShape } from "../sources/source-adapter";
import { SourceAdapters } from "../sources/source-adapters";
import { SourceKind } from "../sources/source-kind";
import { EventStore } from "../store/event-store";
import { IntakeRate } from "./intake-rate";
import { mapDelivery } from "./map-delivery";
import { DELIVERY_CHANNEL } from "./store/delivery-repository";
import { type Claimed, IntakeStore } from "./store/intake-store";

const CLAIM_BATCH = 25;
const SWEEP_EVERY = Duration.seconds(30);
const isKind = Schema.is(SourceKind);

const OWN_ADAPTERS: Readonly<Record<string, SourceAdapterShape>> = {
  [LINEAR_APP_KIND]: linearAdapter,
  [GMAIL_KIND]: gmailAdapter,
};

const adapterOf = (
  adapters: typeof SourceAdapters.Service,
  kind: string
): SourceAdapterShape | undefined => {
  const own = kind === GITHUB_APP_KIND ? "github" : kind;
  return OWN_ADAPTERS[kind] ?? (isKind(own) ? adapters[own] : undefined);
};

export class MapJob extends Context.Tag("@avazal/ledger/MapJob")<
  MapJob,
  {
    readonly runOnce: Effect.Effect<number, StoreUnavailable>;
    readonly run: Effect.Effect<never, never, never>;
  }
>() {}

export const MapJobLive = Layer.effect(
  MapJob,
  Effect.gen(function* () {
    const store = yield* IntakeStore;
    const events = yield* EventStore;
    const adapters = yield* SourceAdapters;
    const listener = yield* Listener;
    const rate = yield* IntakeRate;

    const process = (claimed: Claimed) =>
      store.source(claimed.row.org_id, claimed.row.source_id, true).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () =>
              Effect.succeed({
                state: "failed" as const,
                reason: "source_disabled" as const,
                eventIds: [],
              }),
            onSome: (source) => {
              const adapter = adapterOf(adapters, source.kind);
              return adapter
                ? mapDelivery(
                    {
                      adapter,
                      events,
                      rate,
                      source,
                      store,
                    },
                    claimed
                  )
                : Effect.succeed({
                    state: "failed" as const,
                    reason: "mapping" as const,
                    eventIds: [],
                  });
            },
          })
        ),
        Effect.flatMap((finished) => store.finish(claimed, finished)),
        Effect.catchTag("RateLimited", (limited) =>
          store.defer(claimed, Duration.seconds(limited.retryAfterSeconds))
        ),
        Effect.annotateLogs({
          deliveryId: claimed.row.id,
          sourceId: claimed.row.source_id,
        }),
        Effect.withSpan("MapJob.process", {
          attributes: { orgId: claimed.row.org_id },
        })
      );

    const runOnce = store.claim(CLAIM_BATCH).pipe(
      Effect.flatMap((claimed) =>
        Effect.as(
          Effect.forEach(claimed, process, { discard: true }),
          claimed.length
        )
      ),
      Effect.withSpan("MapJob.runOnce")
    );

    const drain = runOnce.pipe(
      Effect.repeat({ while: (claimed) => claimed === CLAIM_BATCH }),
      Effect.catchAll((error) =>
        Effect.logWarning("map job pass failed", error)
      )
    );

    const run = Effect.scoped(
      Effect.gen(function* () {
        const wakes = yield* Queue.sliding<void>(1);
        yield* listener.listen({
          channels: [DELIVERY_CHANNEL],
          onNotification: () => Queue.unsafeOffer(wakes, undefined),
          onReconnect: Queue.offer(wakes, undefined),
        });
        yield* Effect.forkScoped(
          Effect.repeat(
            Queue.offer(wakes, undefined),
            Schedule.spaced(SWEEP_EVERY)
          )
        );
        return yield* Effect.forever(Effect.zipRight(Queue.take(wakes), drain));
      })
    ).pipe(Effect.withSpan("MapJob.run"));

    return MapJob.of({ runOnce, run });
  })
);
