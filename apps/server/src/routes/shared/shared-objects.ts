import { Membership } from "@avazal/auth/membership/membership";
import { ChatJobs } from "@avazal/chat-sync/services/chat-jobs";
import { type ExternalId, toExternalId } from "@avazal/schema/chat/ids";
import {
  Guest,
  OrganizationId,
  type Session,
  type UserId,
} from "@avazal/schema/principal";
import {
  type SharedCard,
  type SharedObject,
  type SharedTarget,
  type SharedVisitor,
  sharedTarget,
} from "@avazal/schema/shared/api";
import type { TaskSource } from "@avazal/schema/tasks/tasks";
import type { HttpApiError } from "@effect/platform";
import { Array as Arr, Context, Effect, Layer, Option } from "effect";
import { notFound } from "../../http/api-errors";
import {
  makeSharedPlaces,
  type SharedPlace,
} from "../../repositories/shared-places";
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
  readonly snapshot: (reach: SharedReach) => Effect.Effect<void>;
  readonly syncedTasks: (reach: SharedReach) => Effect.Effect<SyncedTasks>;
}

interface SyncedTasks {
  readonly source: TaskSource;
  readonly syncedAt: Option.Option<Date>;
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
    const jobs = yield* ChatJobs;
    const membership = yield* Membership;

    const titleOf = (target: SharedTarget, place: SharedPlace) =>
      target._tag === "List"
        ? Effect.succeed(Option.some(place.title))
        : places.itemTitle(place, target.fileId, target.itemId);

    const answer = (
      target: SharedTarget,
      place: SharedPlace,
      reach: Option.Option<SharedReach>,
      closed: SharedCard["state"]
    ) =>
      Effect.map(
        titleOf(target, place),
        Option.match({
          onNone: (): SharedObject | SharedCard => GONE,
          onSome: (title) =>
            Option.match(reach, {
              onNone: (): SharedObject | SharedCard =>
                cardOf(closed, target, place),
              onSome: (found) => objectOf(target, found, title),
            }),
        })
      );

    const homeOf = (userId: UserId, found: readonly SharedPlace[]) =>
      Effect.map(
        Effect.forEach(
          found,
          (place) =>
            Effect.map(
              membership.lookup(
                userId,
                OrganizationId.make(place.organizationId)
              ),
              Option.as(place)
            ),
          { concurrency: "unbounded" }
        ),
        (homes) => Arr.head(Arr.getSomes(homes))
      );

    const asMember = (
      target: SharedTarget,
      userId: UserId,
      home: SharedPlace
    ) =>
      Effect.flatMap(places.seats(userId), (seats) =>
        answer(target, home, reachOf(home, seats), "denied")
      );

    const asGuest = (
      target: SharedTarget,
      guest: Guest,
      found: Arr.NonEmptyReadonlyArray<SharedPlace>
    ) =>
      Effect.flatMap(places.seats(guest.userId), (seats) => {
        const asGuests = seats.map((seat) => ({ ...seat, guest: true }));
        const reach = Arr.findFirst(found, (place) =>
          Option.filter(reachOf(place, asGuests), ({ seat }) =>
            Option.isSome(seat)
          )
        );
        const place = Option.match(reach, {
          onNone: () => found[0],
          onSome: (reached) => reached.place,
        });
        return answer(target, place, reach, "request");
      });

    const resolve: SharedObjectsShape["resolve"] = (visitor, id) =>
      Effect.gen(function* () {
        const target = sharedTarget(id);
        if (Option.isNone(target)) {
          return GONE;
        }
        const found = yield* places.places(target.value.fileId);
        if (!Arr.isNonEmptyReadonlyArray(found)) {
          return GONE;
        }
        if (visitor._tag === "SignedOut") {
          return yield* answer(
            target.value,
            found[0],
            Option.none(),
            "sign_in"
          );
        }
        const { userId } = visitor.session;
        const home = yield* homeOf(userId, found);
        return yield* Option.match(home, {
          onNone: () => asGuest(target.value, Guest.make({ userId }), found),
          onSome: (place) => asMember(target.value, userId, place),
        });
      }).pipe(Effect.withSpan("SharedObjects.resolve"));

    const reach: SharedObjectsShape["reach"] = (member, fileId) =>
      Effect.gen(function* () {
        const home = placeIn(
          yield* places.places(fileId),
          member.organizationId
        );
        if (Option.isNone(home)) {
          return yield* notFound();
        }
        const seats = yield* places.seats(member.userId);
        return yield* Option.match(reachOf(home.value, seats), {
          onNone: notFound,
          onSome: Effect.succeed,
        });
      }).pipe(Effect.withSpan("SharedObjects.reach"));

    const syncedTasks: SharedObjectsShape["syncedTasks"] = (found) =>
      places.syncedRows(found.place).pipe(
        Effect.map(({ rows, members, syncedAt }) => ({
          source: syncedList(found, rows, members),
          syncedAt,
        })),
        Effect.withSpan("SharedObjects.syncedTasks")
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

    return SharedObjects.of({ resolve, reach, snapshot, syncedTasks });
  })
);
