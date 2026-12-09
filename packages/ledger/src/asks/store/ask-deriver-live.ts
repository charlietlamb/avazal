import { Listener } from "@avazal/db-client/listener";
import { Clock, Effect, Layer, Option, Runtime } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { pruneMarks } from "../../inbox/store/marks-repository";
import { OrganizationId } from "../../schema/ids";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import { followTail } from "../../store/tail-follower";
import { readWatermark, seqWrite } from "../../store/watermark";
import { watermarks } from "../../work/store/cursor-repository";
import type { Run } from "../../work/store/tx-rows";
import { CUE_TYPES } from "../ask-batch";
import { AskConfig } from "../ask-config";
import { AskDeriver } from "../ask-deriver";
import { ASK_WINDOW_MS } from "../ask-window";
import { askedSeq, rebuildBehind } from "./ask-cursor-repository";
import { askPass, type Walk } from "./ask-pass";
import {
  cueRows,
  openCues,
  replayCueRows,
  workCueTriggers,
} from "./cue-events";
import { slackAnswerCandidates } from "./slack-channel-answers";

export const AskDeriverLive = Layer.effect(
  AskDeriver,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const listener = yield* Listener;
    const config = yield* AskConfig;
    const { forOrg, services } = yield* makeStoreMethods("AskDeriver");

    const step = (orgId: string, walk: Walk, upTo: number) =>
      Effect.gen(function* () {
        const limit = config.batch;
        const window = { after: walk.scan, upTo, limit };
        const [rows, triggers] = yield* Effect.all(
          [
            cueRows(db, orgId, CUE_TYPES, window),
            config.judge
              ? workCueTriggers(db, orgId, window)
              : Effect.succeed([]),
          ],
          { concurrency: 2 }
        );
        const next = Math.min(
          rows.length < limit ? upTo : (rows.at(-1)?.seq ?? upTo),
          triggers.length < limit ? upTo : (triggers.at(-1) ?? upTo)
        );
        const now = new Date(yield* Clock.currentTimeMillis);
        const replay = yield* replayCueRows(
          db,
          orgId,
          triggers.filter((seq) => seq <= next),
          walk.scan,
          upTo,
          new Date(now.getTime() - ASK_WINDOW_MS)
        );
        const selected = [...rows.filter(({ seq }) => seq <= next), ...replay];
        const seqs = new Map(selected.map(({ id, seq }) => [id, seq]));
        const events = (yield* openCues(orgId, selected))
          .map(({ event }) => ({
            event,
            seq: seqs.get(event.id) ?? next,
          }))
          .sort((a, b) => a.seq - b.seq);
        const requests = new Map(
          replay.map(({ id, requests }) => [id, requests])
        );
        const runtime = Runtime.runPromise(yield* Effect.runtime<never>());
        const run: Run = (effect) => runtime(Effect.provide(effect, services));
        const walked = yield* storeCall(() =>
          seqWrite(db, orgId, async (tx) => {
            const matching = new Set(
              (
                await slackAnswerCandidates(
                  tx,
                  run,
                  orgId,
                  events
                    .filter(({ event }) => requests.has(event.id))
                    .map(({ event }) => event),
                  walk.cursor
                )
              )
                .filter(({ event, previous }) =>
                  requests.get(event)?.includes(previous)
                )
                .map(({ event }) => event)
            );
            return askPass({
              orgId,
              events: events.filter(
                ({ event }) => !requests.has(event.id) || matching.has(event.id)
              ),
              walk,
              next,
              now,
              run,
              judge: config.judge,
              threadCap: config.threadCap,
            })(tx);
          })
        );
        return Option.getOrElse(walked, () => ({ ...walk, scan: upTo }));
      });

    const derive = (orgId: OrganizationId) =>
      forOrg(
        "derive",
        orgId
      )(
        Effect.gen(function* () {
          const upTo = yield* readWatermark(db, orgId);
          const cursor = yield* storeCall(async () => {
            await rebuildBehind(db, orgId, config.judge);
            return askedSeq(db, orgId, config.judge);
          });
          const walk: Walk = {
            cursor,
            scan: cursor,
            held: new Set(),
            holdAt: Option.none(),
          };
          const { cursor: reached } = yield* Effect.iterate(walk, {
            while: ({ scan }) => scan < upTo,
            body: (at) => step(orgId, at, upTo),
          });
          if (cursor === 0 && reached === upTo) {
            yield* pruneMarks(db, orgId);
          }
          return reached;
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
