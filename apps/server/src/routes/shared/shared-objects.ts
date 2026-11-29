import {
  makeSharedPlaces,
  type SharedPlace,
} from "@avazal/access/repositories/shared-places";
import { type ExternalId, toExternalId } from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import {
  type SharedCard,
  type SharedObject,
  type SharedTarget,
  type SharedVisitor,
  sharedTarget,
} from "@avazal/schema/shared/api";
import type { TaskSource } from "@avazal/schema/tasks/tasks";
import { HttpApiError } from "@effect/platform";
import { Context, Effect, Layer, Option } from "effect";
import {
  cardOf,
  placeIn,
  reachOf,
  type SharedReach,
  sharerSlackUrlOf,
} from "./shared-access";
import { syncedList } from "./synced-list";

export interface SharedObjectsShape {
  readonly reach: (
    member: Session,
    fileId: ExternalId
  ) => Effect.Effect<SharedReach, HttpApiError.NotFound>;
  readonly resolve: (
    visitor: SharedVisitor,
    id: string
  ) => Effect.Effect<SharedObject | SharedCard>;
  readonly syncedTasks: (reach: SharedReach) => Effect.Effect<TaskSource>;
}

export class SharedObjects extends Context.Tag("@avazal/server/SharedObjects")<
  SharedObjects,
  SharedObjectsShape
>() {}

const GONE: SharedCard = { state: "gone" };

const objectOf = (
  target: SharedTarget,
  reach: SharedReach,
  title: string
): SharedObject => {
  const frame = {
    conversationId: reach.host.id,
    conversationName: reach.host.name ?? reach.place.workspaceName,
    conversationKind: reach.host.kind,
    workspaceId: reach.place.workspaceId,
    workspaceName: reach.place.workspaceName,
    ...Option.match(reach.seat, {
      onNone: () => ({}),
      onSome: (seat) => ({ viewerId: toExternalId(seat.memberExternalId) }),
    }),
    ...Option.match(sharerSlackUrlOf(reach.place), {
      onNone: () => ({}),
      onSome: (sharerSlackUrl) => ({ sharerSlackUrl }),
    }),
    fileId: target.fileId,
    title,
    ...Option.match(reach.place.sharerName, {
      onNone: () => ({}),
      onSome: (sharerName) => ({ sharerName }),
    }),
  };
  return target._tag === "List"
    ? { _tag: "List", ...frame }
    : { _tag: "Item", ...frame, itemId: target.itemId };
};

export const SharedObjectsLive = Layer.effect(
  SharedObjects,
  Effect.gen(function* () {
    const places = yield* makeSharedPlaces;

    const titleOf = (target: SharedTarget, place: SharedPlace) =>
      target._tag === "List"
        ? Effect.succeed(Option.some(place.title))
        : places.itemTitle(place, target.fileId, target.itemId);

    const visit = (
      visitor: SharedVisitor,
      target: SharedTarget,
      place: SharedPlace,
      home: Option.Option<SharedPlace>,
      title: string
    ) =>
      Effect.gen(function* () {
        if (visitor._tag === "SignedOut") {
          return cardOf("sign_in", target, place);
        }
        if (Option.isNone(visitor.member) || Option.isNone(home)) {
          return cardOf("request", target, place);
        }
        const seats = yield* places.seats(visitor.member.value.userId);
        return Option.match(reachOf(place, seats), {
          onNone: (): SharedObject | SharedCard =>
            cardOf("denied", target, place),
          onSome: (reach) => objectOf(target, reach, title),
        });
      });

    const resolve: SharedObjectsShape["resolve"] = (visitor, id) =>
      Effect.gen(function* () {
        const target = sharedTarget(id);
        if (Option.isNone(target)) {
          return GONE;
        }
        const found = yield* places.places(target.value.fileId);
        const home =
          visitor._tag === "SignedIn"
            ? Option.flatMap(visitor.member, (member) =>
                placeIn(found, member.organizationId)
              )
            : Option.none<SharedPlace>();
        const place = Option.orElse(home, () => Option.fromNullable(found[0]));
        if (Option.isNone(place)) {
          return GONE;
        }
        const title = yield* titleOf(target.value, place.value);
        if (Option.isNone(title)) {
          return GONE;
        }
        return yield* visit(
          visitor,
          target.value,
          place.value,
          home,
          title.value
        );
      }).pipe(Effect.withSpan("SharedObjects.resolve"));

    const reach: SharedObjectsShape["reach"] = (member, fileId) =>
      Effect.gen(function* () {
        const home = placeIn(
          yield* places.places(fileId),
          member.organizationId
        );
        if (Option.isNone(home)) {
          return yield* new HttpApiError.NotFound();
        }
        const seats = yield* places.seats(member.userId);
        return yield* Option.match(reachOf(home.value, seats), {
          onNone: () => Effect.fail(new HttpApiError.NotFound()),
          onSome: Effect.succeed,
        });
      }).pipe(Effect.withSpan("SharedObjects.reach"));

    const syncedTasks: SharedObjectsShape["syncedTasks"] = (found) =>
      places.syncedRows(found.place).pipe(
        Effect.map(({ rows, members }) => syncedList(found, rows, members)),
        Effect.withSpan("SharedObjects.syncedTasks")
      );

    return SharedObjects.of({ resolve, reach, syncedTasks });
  })
);
