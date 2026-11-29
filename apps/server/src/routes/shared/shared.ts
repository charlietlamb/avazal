import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { ChatRejected } from "@avazal/schema/chat/api/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { CurrentMember, type Session } from "@avazal/schema/principal";
import { SharedViewer, SharedViewerMember } from "@avazal/schema/shared/api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect, Layer, Option } from "effect";
import { makeAuthenticate, makeSignedIn } from "../authentication";
import { answered } from "../chat/chat-errors";
import type { SharedReach } from "./shared-access";
import {
  SharedObjects,
  SharedObjectsLive,
  type SharedVisitor,
} from "./shared-objects";

export const SharedViewerLive = Layer.effect(
  SharedViewer,
  Effect.map(makeAuthenticate, Effect.option)
);

const LISTS_CONSENT = new ChatRejected({
  reason: "Let Avazal edit Slack lists as you to change this list.",
  reconnect: true,
  recovery: "reconnectSlack",
});

const connected = (reach: SharedReach) =>
  Option.exists(reach.seat, (seat) => seat.connected);

export const SharedApiLive = HttpApiBuilder.group(
  AvazalApi,
  "shared",
  (handlers) =>
    Effect.gen(function* () {
      const objects = yield* SharedObjects;
      const signedIn = yield* makeSignedIn;
      const visitor = Effect.gen(function* () {
        const viewer = yield* SharedViewerMember;
        if (Option.isSome(viewer)) {
          return { _tag: "Member", member: viewer.value } as const;
        }
        return (yield* Effect.isSuccess(signedIn))
          ? ({ _tag: "SignedIn" } as const)
          : ({ _tag: "Anonymous" } as const);
      });
      return handlers.handle("resolve", ({ path }) =>
        Effect.flatMap(visitor, (found: SharedVisitor) =>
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
      return handlers
        .handle("tasks", ({ path }) =>
          Effect.gen(function* () {
            const { member, reach } = yield* reached(path.fileId);
            if (!connected(reach)) {
              return yield* objects.syncedTasks(reach);
            }
            return yield* surfaces
              .tasks(member, reach.host.id, path.fileId)
              .pipe(
                Effect.catchTag("WriteNotFound", () =>
                  objects.syncedTasks(reach)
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
            return yield* surfaces
              .createTask(member, reach.host.id, path.fileId, payload)
              .pipe(answered("SharedListsApi.slackCreateTask"));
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
            return yield* surfaces
              .updateTask(
                member,
                reach.host.id,
                path.fileId,
                path.itemId,
                payload
              )
              .pipe(answered("SharedListsApi.slackUpdateTask"));
          }).pipe(
            Effect.withSpan("SharedListsApi.updateTask"),
            Effect.annotateLogs(path)
          )
        );
    })
).pipe(Layer.provide(SharedObjectsLive));
