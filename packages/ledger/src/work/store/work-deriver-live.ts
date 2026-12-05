import type { Cipher } from "@avazal/crypto/sealing/cipher";
import { Listener } from "@avazal/db-client/listener";
import {
  Clock,
  Duration,
  Effect,
  HashMap,
  Layer,
  Option,
  Queue,
  Ref,
  Runtime,
  Schedule,
} from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { CurrentLinkModel } from "../../links/model/link-model-live";
import { OrganizationId } from "../../schema/ids";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import { seqWrite, TAIL_CHANNEL } from "../../store/watermark";
import { WorkDeriver } from "../work-deriver";
import { lastDerived, watermarks } from "./cursor-repository";
import { derivePass } from "./pass";

const DRAIN_EVERY = Duration.seconds(30);

export const WorkDeriverLive = Layer.effect(
  WorkDeriver,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const listener = yield* Listener;
    const { model } = yield* CurrentLinkModel;
    const { forOrg } = yield* makeStoreMethods("WorkDeriver");
    const cursors = yield* Ref.make(HashMap.empty<string, number>());

    const derive = (orgId: OrganizationId, after: number) =>
      forOrg(
        "derive",
        orgId
      )(
        Effect.gen(function* () {
          const run = Runtime.runPromise(yield* Effect.runtime<Cipher>());
          const now = new Date(yield* Clock.currentTimeMillis);
          return yield* storeCall(() =>
            seqWrite(db, orgId, derivePass({ model, now, orgId, run }, after))
          );
        })
      );

    const cursorOf = (orgId: string) =>
      Effect.flatMap(Ref.get(cursors), (held) =>
        Option.match(HashMap.get(held, orgId), {
          onNone: () => lastDerived(db, orgId),
          onSome: Effect.succeed,
        })
      );

    const follow = (orgId: string, watermark: number) =>
      Effect.flatMap(cursorOf(orgId), (after) =>
        after >= watermark
          ? Effect.void
          : Effect.flatMap(derive(OrganizationId.make(orgId), after), (next) =>
              Ref.update(cursors, HashMap.set(orgId, next))
            )
      ).pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("work derivation failed", error)
        ),
        Effect.annotateLogs({ orgId })
      );

    const catchUp = Effect.flatMap(watermarks(db), (rows) =>
      Effect.forEach(rows, ({ orgId, seq }) => follow(orgId, seq), {
        discard: true,
      })
    ).pipe(Effect.withSpan("WorkDeriver.catchUp"));

    const run = Effect.scoped(
      Effect.gen(function* () {
        const wakes = yield* Queue.sliding<void>(1);
        yield* listener.listen({
          channels: [TAIL_CHANNEL],
          onNotification: () => Queue.unsafeOffer(wakes, undefined),
          onReconnect: Queue.offer(wakes, undefined),
        });
        yield* Effect.forkScoped(
          Effect.repeat(
            Queue.offer(wakes, undefined),
            Schedule.spaced(DRAIN_EVERY)
          )
        );
        return yield* Effect.forever(
          Effect.zipRight(
            Queue.take(wakes),
            Effect.catchAll(catchUp, (error) =>
              Effect.logWarning("work catch-up failed", error)
            )
          )
        );
      })
    ).pipe(Effect.withSpan("WorkDeriver.run"));

    return WorkDeriver.of({ derive, catchUp, run });
  })
);

export const WorkDeriverWorkersLive = Layer.scopedDiscard(
  Effect.flatMap(WorkDeriver, (deriver) => Effect.forkScoped(deriver.run))
);
