import { Listener } from "@avazal/db-client/listener";
import { Clock, Effect, Layer } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { OrganizationId } from "../../schema/ids";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import { followTail } from "../../store/tail-follower";
import { readWatermark, seqWrite } from "../../store/watermark";
import { watermarks } from "../../work/store/cursor-repository";
import { CUE_TYPES } from "../ask-batch";
import { AskConfig } from "../ask-config";
import { AskDeriver } from "../ask-deriver";
import { askedSeq } from "./ask-cursor-repository";
import { askPass } from "./ask-pass";
import { cueRows, openCues } from "./cue-events";

export const AskDeriverLive = Layer.effect(
  AskDeriver,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const listener = yield* Listener;
    const config = yield* AskConfig;
    const { forOrg } = yield* makeStoreMethods("AskDeriver");

    const step = (orgId: string, after: number, upTo: number) =>
      Effect.gen(function* () {
        const limit = config.batch;
        const rows = yield* cueRows(db, orgId, CUE_TYPES, {
          after,
          upTo,
          limit,
        });
        const next = rows.length < limit ? upTo : (rows.at(-1)?.seq ?? upTo);
        const events = (yield* openCues(orgId, rows)).map((cue) => cue.event);
        const now = new Date(yield* Clock.currentTimeMillis);
        return yield* storeCall(() =>
          seqWrite(
            db,
            orgId,
            askPass({
              orgId,
              events,
              after,
              next,
              now,
              judge: config.judge,
              threadCap: config.threadCap,
            })
          )
        );
      });

    const derive = (orgId: OrganizationId) =>
      forOrg(
        "derive",
        orgId
      )(
        Effect.gen(function* () {
          const upTo = yield* readWatermark(db, orgId);
          const from = yield* storeCall(() =>
            askedSeq(db, orgId, config.judge)
          );
          return yield* Effect.iterate(from, {
            while: (at) => at < upTo,
            body: (at) => step(orgId, at, upTo),
          });
        })
      );

    const catchUp = Effect.flatMap(watermarks(db), (rows) =>
      Effect.forEach(
        rows,
        ({ orgId }) =>
          derive(OrganizationId.make(orgId)).pipe(
            Effect.catchAll((error) =>
              Effect.logWarning("ask derivation failed", error)
            ),
            Effect.annotateLogs({ orgId })
          ),
        { discard: true }
      )
    ).pipe(Effect.withSpan("AskDeriver.catchUp"));

    const run = followTail(listener, catchUp, "ask catch-up failed").pipe(
      Effect.withSpan("AskDeriver.run")
    );

    return AskDeriver.of({ derive, catchUp, run });
  })
);

export const AskDeriverWorkersLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const { deriver } = yield* AskConfig;
    if (deriver) {
      yield* Effect.forkScoped((yield* AskDeriver).run);
    }
  })
);
