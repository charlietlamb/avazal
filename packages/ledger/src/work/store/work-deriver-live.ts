import { Listener } from "@avazal/db-client/listener";
import { Clock, Effect, HashMap, Layer, Option, Ref } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { CurrentLinkModel } from "../../links/model/link-model-live";
import { OrganizationId } from "../../schema/ids";
import { makeStoreMethods } from "../../store/store-methods";
import { followTail } from "../../store/tail-follower";
import { WorkDeriver } from "../work-deriver";
import { lastDerived, watermarks } from "./cursor-repository";
import { derivePass } from "./pass";
import { sealedSeqWrite } from "./tx-rows";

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
          const now = new Date(yield* Clock.currentTimeMillis);
          return yield* sealedSeqWrite(db, orgId, (run) =>
            derivePass({ model, now, orgId, run }, after)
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

    const run = followTail(listener, catchUp, "work catch-up failed").pipe(
      Effect.withSpan("WorkDeriver.run")
    );

    return WorkDeriver.of({ derive, catchUp, run });
  })
);

export const WorkDeriverWorkersLive = Layer.scopedDiscard(
  Effect.flatMap(WorkDeriver, (deriver) => Effect.forkScoped(deriver.run))
);
