import { Listener } from "@avazal/db-client/listener";
import { Duration, Effect, Layer, Queue, Schedule } from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import { OrganizationId } from "../../../schema/ids";
import { TAIL_CHANNEL } from "../../../store/watermark";
import { watermarks } from "../../../work/store/cursor-repository";
import { LinkJobs } from "../link-jobs";
import { LinkMarker } from "../link-marker";
import { changedSubjects, markedSeq, saveMark } from "./mark-repository";

const DRAIN_EVERY = Duration.seconds(30);
const BATCH = 500;

const isWork = (subject: string) => subject.startsWith("work:");

export const LinkMarkerLive = Layer.effect(
  LinkMarker,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const listener = yield* Listener;
    const jobs = yield* LinkJobs;

    const step = (orgId: string, after: number, upTo: number) =>
      Effect.gen(function* () {
        const changed = yield* changedSubjects(db, orgId, after, upTo, BATCH);
        const subjects = [
          ...new Set(changed.map(({ subject }) => subject)),
        ].filter((subject) => !isWork(subject));
        if (subjects.length > 0) {
          yield* jobs.markDirty(OrganizationId.make(orgId), subjects);
        }
        const next =
          changed.length < BATCH ? upTo : (changed.at(-1)?.seq ?? upTo);
        yield* saveMark(db, orgId, next);
        return next;
      });

    const follow = (orgId: string, watermark: number) =>
      Effect.flatMap(markedSeq(db, orgId), (after) =>
        Effect.iterate(after, {
          while: (at) => at < watermark,
          body: (at) => step(orgId, at, watermark),
        })
      ).pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("link marking failed", error)
        ),
        Effect.annotateLogs({ orgId })
      );

    const catchUp = Effect.flatMap(watermarks(db), (rows) =>
      Effect.forEach(rows, ({ orgId, seq }) => follow(orgId, seq), {
        discard: true,
      })
    ).pipe(Effect.withSpan("LinkMarker.catchUp"));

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
              Effect.logWarning("link marking catch-up failed", error)
            )
          )
        );
      })
    ).pipe(Effect.withSpan("LinkMarker.run"));

    return LinkMarker.of({ catchUp, run });
  })
);

export const LinkMarkerWorkersLive = Layer.scopedDiscard(
  Effect.flatMap(LinkMarker, (marker) => Effect.forkScoped(marker.run))
);
