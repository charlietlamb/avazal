import { ChatHints } from "@avazal/chat/services/chat-hints";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { ChatRejected } from "@avazal/schema/chat/api/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import {
  CurrentVisitor,
  PrincipalAuthentication,
  type SharedVisitor,
  sharedTarget,
} from "@avazal/schema/shared/api";
import type { Task, TaskField } from "@avazal/schema/tasks/tasks";
import {
  HttpApiBuilder,
  HttpApiError,
  HttpServerRequest,
} from "@effect/platform";
import {
  Clock,
  Duration,
  Effect,
  Fiber,
  Layer,
  Option,
  Record,
  Stream,
} from "effect";
import { sseResponse } from "../../http/hint-stream";
import { makeMemberOf, makeSignedIn } from "../authentication";
import { answered } from "../chat/chat-errors";
import type { SharedReach } from "./shared-access";
import { sharedEventStream } from "./shared-events";
import {
  SharedObjects,
  SharedObjectsLive,
  type SharedWriter,
} from "./shared-objects";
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

export const SharedApiLive = HttpApiBuilder.group(
  AvazalApi,
  "shared",
  (handlers) =>
    Effect.gen(function* () {
      const objects = yield* SharedObjects;
      const hints = yield* ChatHints;
      const signedIn = yield* makeSignedIn;
      return handlers
        .handle("resolve", ({ path, urlParams }) =>
          Effect.flatMap(CurrentVisitor, (found) =>
            objects.resolve(found, path.id, urlParams.link)
          ).pipe(Effect.withSpan("SharedApi.resolve"))
        )
        .handle("events", ({ path }) =>
          Effect.gen(function* () {
            const visitor = yield* CurrentVisitor;
            const target = sharedTarget(path.id);
            if (visitor._tag === "SignedOut" || Option.isNone(target)) {
              return yield* new HttpApiError.NotFound();
            }
            const { fileId } = target.value;
            const seen = yield* objects.visit(visitor, fileId);
            const request = yield* HttpServerRequest.HttpServerRequest;
            const sameUser = signedIn.pipe(
              Effect.provideService(
                HttpServerRequest.HttpServerRequest,
                request
              ),
              Effect.map(({ userId }) => userId === visitor.session.userId),
              Effect.orElseSucceed(() => false)
            );
            const stillVisible = Effect.zipWith(
              sameUser,
              Effect.isSuccess(objects.visit(visitor, fileId)),
              (same, visible) => same && visible
            );
            const body = Stream.unwrapScoped(
              Effect.map(
                hints.subscribe(seen.reach.place.organizationId),
                (signals) =>
                  sharedEventStream(objects, seen, signals, stillVisible)
              )
            );
            return yield* sseResponse(body, Effect.succeed("valid"));
          }).pipe(
            Effect.withSpan("SharedApi.events"),
            Effect.annotateLogs(path)
          )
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
        Effect.flatMap(CurrentVisitor, (visitor) =>
          objects.visit(visitor, fileId)
        );
      const writing = (fileId: ExternalId) =>
        Effect.flatMap(reached(fileId), ({ reach, writer }) =>
          Option.match(writer, {
            onNone: () => Effect.fail(LISTS_CONSENT),
            onSome: (found) => Effect.succeed({ reach, writer: found }),
          })
        );
      const liveFields = (
        { session, conversationId }: SharedWriter,
        fileId: ExternalId
      ) => surfaces.taskFields(session, conversationId, fileId);
      const fieldsFor = (
        writer: SharedWriter,
        fileId: ExternalId,
        fieldIds: readonly string[]
      ) =>
        fieldIds.some(isSyncedField)
          ? Effect.map(liveFields(writer, fileId), Option.some)
          : Effect.succeedNone;
      const written =
        (
          reach: SharedReach,
          writer: SharedWriter,
          fileId: ExternalId,
          live: Option.Option<readonly TaskField[]>
        ) =>
        <T extends Task>(task: T) =>
          Option.match(live, {
            onNone: () => liveFields(writer, fileId),
            onSome: Effect.succeed,
          }).pipe(
            Effect.flatMap((fields) => objects.storeTask(reach, task, fields)),
            Effect.catchAll((error) =>
              Effect.logWarning("shared list write not stored").pipe(
                Effect.annotateLogs({ reason: error._tag })
              )
            ),
            Effect.as(
              Option.match(live, {
                onNone: () => task,
                onSome: (fields) => syncedFieldMap(fields).toSynced(task),
              })
            )
          );
      const writeWith = <T extends Task, E, R>(
        { reach, writer }: { reach: SharedReach; writer: SharedWriter },
        fileId: ExternalId,
        fieldIds: readonly string[],
        write: (toLive: (fieldId: string) => string) => Effect.Effect<T, E, R>
      ) =>
        Effect.flatMap(fieldsFor(writer, fileId, fieldIds), (live) =>
          write(
            Option.match(live, {
              onNone: () => SAME_FIELDS,
              onSome: syncedFieldMap,
            }).toLive
          ).pipe(Effect.flatMap(written(reach, writer, fileId, live)))
        );
      return handlers
        .handle("tasks", ({ path }) =>
          Effect.gen(function* () {
            const { reach, writer } = yield* reached(path.fileId);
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
            if (Option.isNone(writer) || (complete && tooLargeToReadLive)) {
              return synced.source;
            }
            const live = Fiber.join(
              yield* Effect.forkDaemon(
                surfaces.tasks(
                  writer.value.session,
                  writer.value.conversationId,
                  path.fileId
                )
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
          Effect.flatMap(writing(path.fileId), (found) =>
            writeWith(
              found,
              path.fileId,
              Record.keys(payload.values),
              (toLive) =>
                surfaces.createTask(
                  found.writer.session,
                  found.writer.conversationId,
                  path.fileId,
                  { values: Record.mapKeys(payload.values, toLive) }
                )
            ).pipe(answered("SharedListsApi.slackCreateTask"))
          ).pipe(
            Effect.withSpan("SharedListsApi.createTask"),
            Effect.annotateLogs(path)
          )
        )
        .handle("updateTask", ({ path, payload }) =>
          Effect.flatMap(writing(path.fileId), (found) =>
            writeWith(found, path.fileId, [payload.fieldId], (toLive) =>
              surfaces.updateTask(
                found.writer.session,
                found.writer.conversationId,
                path.fileId,
                path.itemId,
                { ...payload, fieldId: toLive(payload.fieldId) }
              )
            ).pipe(answered("SharedListsApi.slackUpdateTask"))
          ).pipe(
            Effect.withSpan("SharedListsApi.updateTask"),
            Effect.annotateLogs(path)
          )
        );
    })
).pipe(Layer.provide(SharedObjectsLive));
