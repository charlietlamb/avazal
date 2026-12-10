import { Listener } from "@avazal/db-client/listener";
import { Clock, Effect, Layer, Option } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { pruneMarks } from "../../inbox/store/marks-repository";
import { OrganizationId } from "../../schema/ids";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import { followTail } from "../../store/tail-follower";
import { readWatermark } from "../../store/watermark";
import { watermarks } from "../../work/store/cursor-repository";
import { sealedSeqWrite } from "../../work/store/tx-rows";
import { CUE_TYPES } from "../ask-batch";
import { AskConfig } from "../ask-config";
import { AskDeriver } from "../ask-deriver";
import { ASK_WINDOW_MS } from "../ask-window";
import { askedSeq, rebuildBehind } from "./ask-cursor-repository";
import { askPass, type Walk } from "./ask-pass";
import { type ChannelAsk, channelAsks } from "./channel-asks";
import { cueRows, openCues, replayCueRows } from "./cue-events";

export const AskDeriverLive = Layer.effect(
  AskDeriver,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const listener = yield* Listener;
    const config = yield* AskConfig;
    const { forOrg } = yield* makeStoreMethods("AskDeriver");

    const step = (orgId: string, walk: Walk, upTo: number) =>
      Effect.gen(function* () {
        const limit = config.batch;
        const rows = yield* cueRows(db, orgId, CUE_TYPES, {
          after: walk.scan,
          upTo,
          limit,
        });
        const next = rows.length < limit ? upTo : (rows.at(-1)?.seq ?? upTo);
        const now = new Date(yield* Clock.currentTimeMillis);
        const since = new Date(now.getTime() - ASK_WINDOW_MS);
        const replayed = config.judge
          ? yield* replayCueRows(
              db,
              orgId,
              { after: walk.scan, upTo: next, limit },
              since
            )
          : [];
        const selected = [...rows, ...replayed];
        const seqs = new Map(selected.map(({ id, seq }) => [id, seq]));
        const events = (yield* openCues(orgId, selected))
          .map(({ event }) => ({ event, seq: seqs.get(event.id) ?? next }))
          .sort((a, b) => a.seq - b.seq);
        const channel: ReadonlyMap<string, readonly ChannelAsk[]> = config.judge
          ? yield* channelAsks(
              db,
              orgId,
              events
                .map(({ event }) => event)
                .filter(({ occurredAt }) => occurredAt >= since)
            )
          : new Map();
        const replays = new Set(replayed.map(({ id }) => id));
        const walked = yield* sealedSeqWrite(db, orgId, () =>
          askPass({
            orgId,
            events: events.filter(
              ({ event }) => !replays.has(event.id) || channel.has(event.id)
            ),
            walk,
            next,
            now,
            channel,
            judge: config.judge,
            threadCap: config.threadCap,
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
