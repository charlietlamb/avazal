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
  type SharedRole,
  type SharedRun,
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
  reachOf,
  type SharedReach,
  sharerSlackUrlOf,
} from "./shared-access";
import { makeSharedRuns, sharedRunId } from "./shared-runs";
import { syncedList } from "./synced-list";

export interface SharedVisit {
  readonly reach: SharedReach;
  readonly role: SharedRole;
  readonly writer: Option.Option<Session>;
}

export interface SharedObjectsShape {
  readonly eventHead: (place: SharedPlace) => Effect.Effect<number>;
  readonly fileChanged: (
    place: SharedPlace,
    after: number,
    through: number
  ) => Effect.Effect<boolean>;
  readonly resolve: (
    visitor: SharedVisitor,
    id: string
  ) => Effect.Effect<SharedObject | SharedRun | SharedCard>;
  readonly snapshot: (reach: SharedReach) => Effect.Effect<void>;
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

interface Standing {
  readonly closed: SharedCard["state"];
  readonly place: SharedPlace;
  readonly visit: Option.Option<SharedVisit>;
}

export class SharedObjects extends Context.Tag("@avazal/server/SharedObjects")<
  SharedObjects,
  SharedObjectsShape
>() {}

const GONE: SharedCard = { state: "gone" };

const MEMBER: SharedRole = { _tag: "Member" };

const objectOf = (
  target: SharedTarget,
  { reach, role }: SharedVisit,
  title: string,
  partnerTeamName: Option.Option<string>
): SharedObject => {
  const frame = {
    viewer: role,
    ...Option.match(partnerTeamName, {
      onNone: () => ({}),
      onSome: (name) => ({ partnerTeamName: name }),
    }),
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
    const runs = yield* makeSharedRuns;
    const jobs = yield* ChatJobs;
    const membership = yield* Membership;

    const titleOf = (target: SharedTarget, place: SharedPlace) =>
      target._tag === "List"
        ? Effect.succeed(Option.some(place.title))
        : places.itemTitle(place, target.fileId, target.itemId);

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

    const asMember = (userId: UserId, home: SharedPlace) =>
      Effect.map(
        places.seats(userId),
        (seats): Standing => ({
          closed: "denied",
          place: home,
          visit: Option.map(reachOf(home, seats), (reach) => ({
            reach,
            role: MEMBER,
            writer: Option.exists(reach.seat, (seat) => seat.connected)
              ? Option.some({ organizationId: home.organizationId, userId })
              : Option.none(),
          })),
        })
      );

    const asGuest = (
      guest: Guest,
      found: Arr.NonEmptyReadonlyArray<SharedPlace>
    ) =>
      Effect.flatMap(places.seats(guest.userId), (seats) => {
        const asGuests = seats.map((seat) => ({
          ...seat,
          connected: false,
          guest: true,
        }));
        const seated = Arr.findFirst(found, (place) =>
          Option.flatMap(reachOf(place, asGuests), (reach) =>
            Option.map(reach.seat, (seat) => ({ reach, seat }))
          )
        );
        return Option.match(seated, {
          onNone: () =>
            Effect.succeed<Standing>({
              closed: "request",
              place: found[0],
              visit: Option.none(),
            }),
          onSome: ({ reach, seat }) =>
            Effect.map(
              places.teamName(reach.place, seat),
              (teamName): Standing => ({
                closed: "request",
                place: reach.place,
                visit: Option.some({
                  reach,
                  role: { _tag: "Guest", teamName },
                  writer: Option.none(),
                }),
              })
            ),
        });
      });

    const standing = (
      visitor: SharedVisitor,
      found: Arr.NonEmptyReadonlyArray<SharedPlace>
    ) => {
      if (visitor._tag === "SignedOut") {
        return Effect.succeed<Standing>({
          closed: "sign_in",
          place: found[0],
          visit: Option.none(),
        });
      }
      const { userId } = visitor.session;
      return Effect.flatMap(
        homeOf(userId, found),
        Option.match({
          onNone: () => asGuest(Guest.make({ userId }), found),
          onSome: (home) => asMember(userId, home),
        })
      );
    };

    const resolve: SharedObjectsShape["resolve"] = (visitor, id) =>
      Effect.gen(function* () {
        const run = sharedRunId(id);
        if (Option.isSome(run)) {
          return yield* runs.resolve(visitor, run.value);
        }
        const target = sharedTarget(id);
        if (Option.isNone(target)) {
          return GONE;
        }
        const found = yield* places.places(target.value.fileId);
        if (!Arr.isNonEmptyReadonlyArray(found)) {
          return GONE;
        }
        const { closed, place, visit } = yield* standing(visitor, found);
        const title = yield* titleOf(target.value, place);
        if (Option.isNone(title)) {
          return GONE;
        }
        if (Option.isNone(visit)) {
          return cardOf(closed, target.value, place);
        }
        const { reach, role } = visit.value;
        const partner =
          role._tag === "Member"
            ? yield* places.partnerTeamName(reach.place, reach.host)
            : Option.none<string>();
        return objectOf(target.value, visit.value, title.value, partner);
      }).pipe(Effect.withSpan("SharedObjects.resolve"));

    const visit: SharedObjectsShape["visit"] = (visitor, fileId) =>
      Effect.gen(function* () {
        const found = yield* places.places(fileId);
        if (!Arr.isNonEmptyReadonlyArray(found)) {
          return yield* notFound();
        }
        return yield* Option.match((yield* standing(visitor, found)).visit, {
          onNone: notFound,
          onSome: Effect.succeed,
        });
      }).pipe(Effect.withSpan("SharedObjects.visit"));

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

    return SharedObjects.of({
      eventHead: places.eventHead,
      fileChanged: places.fileChanged,
      resolve,
      snapshot,
      syncedTasks,
      visit,
    });
  })
);
