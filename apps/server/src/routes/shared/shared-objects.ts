import { Membership } from "@avazal/auth/membership/membership";
import { ChatJobs } from "@avazal/chat-sync/services/chat-jobs";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { SharedVisitor } from "@avazal/schema/shared/api";
import type { Task, TaskField, TaskSource } from "@avazal/schema/tasks/tasks";
import type { HttpApiError } from "@effect/platform";
import { Array as Arr, Context, Effect, Layer, Option } from "effect";
import { notFound } from "../../http/api-errors";
import {
  makeSharedPlaces,
  type SharedPlace,
} from "../../repositories/shared-places";
import { CanvasSnapshots, CanvasSnapshotsLive } from "./canvas-snapshots";
import type { SharedReach } from "./shared-access";
import { makeSharedResolve, type Resolution } from "./shared-resolve";
import { makeSharedRuns } from "./shared-runs";
import { makeSharedStanding, type SharedVisit } from "./shared-standing";
import { syncedList } from "./synced-list";

export interface SharedObjectsShape {
  readonly eventHead: (place: SharedPlace) => Effect.Effect<number>;
  readonly fileChanged: (
    place: SharedPlace,
    after: number,
    through: number
  ) => Effect.Effect<boolean>;
  readonly resolve: (
    visitor: SharedVisitor,
    id: string,
    link: string | undefined
  ) => Effect.Effect<Resolution>;
  readonly snapshot: (reach: SharedReach) => Effect.Effect<void>;
  readonly storeTask: (
    reach: SharedReach,
    task: Task,
    fields: readonly TaskField[]
  ) => Effect.Effect<void>;
  readonly syncedTasks: (reach: SharedReach) => Effect.Effect<SyncedTasks>;
  readonly visit: (
    visitor: SharedVisitor,
    fileId: ExternalId
  ) => Effect.Effect<SharedVisit, HttpApiError.NotFound>;
}

interface SyncedTasks {
  readonly source: TaskSource;
  readonly syncedAt: Option.Option<Date>;
}

export class SharedObjects extends Context.Tag("@avazal/server/SharedObjects")<
  SharedObjects,
  SharedObjectsShape
>() {}

export const SharedObjectsLive = Layer.effect(
  SharedObjects,
  Effect.gen(function* () {
    const places = yield* makeSharedPlaces;
    const runs = yield* makeSharedRuns;
    const jobs = yield* ChatJobs;
    const membership = yield* Membership;
    const snapshots = yield* CanvasSnapshots;
    const surfaces = yield* ChatSurfaces;

    const standings = makeSharedStanding({ membership, places, snapshots });
    const { resolve } = makeSharedResolve({
      places,
      runs,
      snapshots,
      standings,
      surfaces,
    });

    const visit: SharedObjectsShape["visit"] = (visitor, fileId) =>
      Effect.gen(function* () {
        const found = yield* places.places(fileId, "list");
        if (!Arr.isNonEmptyReadonlyArray(found)) {
          return yield* notFound();
        }
        return yield* Option.match(
          (yield* standings.standing(visitor, found)).visit,
          { onNone: notFound, onSome: Effect.succeed }
        );
      }).pipe(Effect.withSpan("SharedObjects.visit"));

    const syncedTasks: SharedObjectsShape["syncedTasks"] = (found) =>
      places.syncedRows(found.place).pipe(
        Effect.map(({ rows, members, syncedAt }) => ({
          source: syncedList(found, rows, members),
          syncedAt,
        })),
        Effect.withSpan("SharedObjects.syncedTasks")
      );

    const storeTask: SharedObjectsShape["storeTask"] = (found, task, fields) =>
      places.storeTask(
        found.place,
        task,
        fields,
        Option.getOrNull(
          Option.map(found.seat, (seat) => seat.memberExternalId)
        )
      );

    const snapshot: SharedObjectsShape["snapshot"] = (found) =>
      jobs
        .enqueue({
          _tag: "ChatSnapshotList",
          workspaceId: found.place.workspaceId,
          fileId: found.place.fileId,
        })
        .pipe(
          Effect.catchTag("Transient", (error) =>
            Effect.logWarning("list snapshot not enqueued").pipe(
              Effect.annotateLogs({ reason: error.reason })
            )
          ),
          Effect.withSpan("SharedObjects.snapshot")
        );

    return SharedObjects.of({
      eventHead: places.eventHead,
      fileChanged: places.fileChanged,
      resolve,
      snapshot,
      storeTask,
      syncedTasks,
      visit,
    });
  })
).pipe(Layer.provide(CanvasSnapshotsLive));
