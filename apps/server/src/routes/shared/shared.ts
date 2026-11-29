import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { ChatRejected } from "@avazal/schema/chat/api/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { CurrentMember, type Session } from "@avazal/schema/principal";
import {
  CurrentVisitor,
  PrincipalAuthentication,
  type SharedVisitor,
} from "@avazal/schema/shared/api";
import { HttpApiBuilder } from "@effect/platform";
import { Clock, Duration, Effect, Fiber, Layer, Option, Record } from "effect";
import { makeMemberOf, makeSignedIn } from "../authentication";
import { answered } from "../chat/chat-errors";
import type { SharedReach } from "./shared-access";
import { SharedObjects, SharedObjectsLive } from "./shared-objects";
import { isSyncedField, SAME_FIELDS, syncedFieldMap } from "./synced-list";

const SIGNED_OUT: SharedVisitor = { _tag: "SignedOut" };

export const PrincipalAuthenticationLive = Layer.effect(
  PrincipalAuthentication,
  Effect.gen(function* () {
    const signedIn = yield* makeSignedIn;
    const memberOf = yield* makeMemberOf;
    return signedIn.pipe(
      Effect.flatMap((signed) =>
        Effect.map(
          Effect.option(memberOf(signed)),
          (member): SharedVisitor => ({
            _tag: "SignedIn",
            session: { userId: signed.userId },
            member,
          })
        )
      ),
      Effect.catchTag("Unauthorized", () => Effect.succeed(SIGNED_OUT))
    );
  })
);

const LISTS_CONSENT = new ChatRejected({
  reason: "Let Avazal edit Slack lists as you to change this list.",
  reconnect: true,
  recovery: "reconnectSlack",
});

const LIVE_READ_BUDGET = Duration.millis(500);
const LIVE_READ_ROWS = 300;
const SNAPSHOT_FRESH = Duration.minutes(5);

const connected = (reach: SharedReach) =>
  Option.exists(reach.seat, (seat) => seat.connected);

export const SharedApiLive = HttpApiBuilder.group(
  AvazalApi,
  "shared",
  (handlers) =>
    Effect.gen(function* () {
      const objects = yield* SharedObjects;
      return handlers.handle("resolve", ({ path }) =>
        Effect.flatMap(CurrentVisitor, (found) =>
          objects.resolve(found, path.id)
        ).pipe(Effect.withSpan("SharedApi.resolve"))
      );
    })
).pipe(Layer.provide(SharedObjectsLive));

export const SharedListsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "sharedLists",
  (handlers) =>
    Effect.gen(function* () {
      const objects = yield* SharedObjects;
      const surfaces = yield* ChatSurfaces;
      const reached = (fileId: ExternalId) =>
        Effect.flatMap(CurrentMember, (member: Session) =>
          Effect.map(objects.reach(member, fileId), (reach) => ({
            member,
            reach,
          }))
        );
      const fieldMap = (
        member: Session,
        reach: SharedReach,
        fileId: ExternalId,
        fieldIds: readonly string[]
      ) =>
        fieldIds.some(isSyncedField)
          ? Effect.map(
              surfaces.taskFields(member, reach.host.id, fileId),
              syncedFieldMap
            )
          : Effect.succeed(SAME_FIELDS);
      return handlers
        .handle("tasks", ({ path }) =>
          Effect.gen(function* () {
            const { member, reach } = yield* reached(path.fileId);
            const synced = yield* objects.syncedTasks(reach);
            const complete = Option.isSome(synced.syncedAt);
            const tooLargeToReadLive =
              synced.source.tasks.length > LIVE_READ_ROWS;
            const now = yield* Clock.currentTimeMillis;
            const fresh = Option.exists(
              synced.syncedAt,
              (at) => now - at.getTime() < Duration.toMillis(SNAPSHOT_FRESH)
            );
            if (!complete || (tooLargeToReadLive && !fresh)) {
              yield* objects.snapshot(reach);
            }
            if (!connected(reach) || (complete && tooLargeToReadLive)) {
              return synced.source;
            }
            const live = Fiber.join(
              yield* Effect.forkDaemon(
                surfaces.tasks(member, reach.host.id, path.fileId)
              )
            );
            return yield* live.pipe(
              Effect.timeout(LIVE_READ_BUDGET),
              Effect.catchTag("TimeoutException", () =>
                complete ? Effect.succeed(synced.source) : live
              ),
              Effect.catchTag("WriteNotFound", () =>
                Effect.succeed(synced.source)
              ),
              Effect.catchTag("Rejected", (error) =>
                complete && error.reconnect !== true
                  ? Effect.succeed(synced.source)
                  : Effect.fail(error)
              ),
              answered("SharedListsApi.slackTasks")
            );
          }).pipe(
            Effect.withSpan("SharedListsApi.tasks"),
            Effect.annotateLogs(path)
          )
        )
        .handle("createTask", ({ path, payload }) =>
          Effect.gen(function* () {
            const { member, reach } = yield* reached(path.fileId);
            if (!connected(reach)) {
              return yield* LISTS_CONSENT;
            }
            return yield* fieldMap(
              member,
              reach,
              path.fileId,
              Record.keys(payload.values)
            ).pipe(
              Effect.flatMap((fields) =>
                surfaces
                  .createTask(member, reach.host.id, path.fileId, {
                    values: Record.mapKeys(payload.values, fields.toLive),
                  })
                  .pipe(Effect.map(fields.toSynced))
              ),
              answered("SharedListsApi.slackCreateTask")
            );
          }).pipe(
            Effect.withSpan("SharedListsApi.createTask"),
            Effect.annotateLogs(path)
          )
        )
        .handle("updateTask", ({ path, payload }) =>
          Effect.gen(function* () {
            const { member, reach } = yield* reached(path.fileId);
            if (!connected(reach)) {
              return yield* LISTS_CONSENT;
            }
            return yield* fieldMap(member, reach, path.fileId, [
              payload.fieldId,
            ]).pipe(
              Effect.flatMap((fields) =>
                surfaces
                  .updateTask(member, reach.host.id, path.fileId, path.itemId, {
                    ...payload,
                    fieldId: fields.toLive(payload.fieldId),
                  })
                  .pipe(Effect.map(fields.toSynced))
              ),
              answered("SharedListsApi.slackUpdateTask")
            );
          }).pipe(
            Effect.withSpan("SharedListsApi.updateTask"),
            Effect.annotateLogs(path)
          )
        );
    })
).pipe(Layer.provide(SharedObjectsLive));
