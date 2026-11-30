import { Membership } from "@avazal/auth/membership/membership";
import { ChatJobs } from "@avazal/chat-sync/services/chat-jobs";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import {
  type ConversationId,
  type ExternalId,
  toExternalId,
} from "@avazal/schema/chat/ids";
import {
  Guest,
  OrganizationId,
  type Session,
  type UserId,
} from "@avazal/schema/principal";
import {
  type SharedCard,
  type SharedDoc,
  type SharedObject,
  type SharedRole,
  type SharedRun,
  type SharedTarget,
  type SharedVisitor,
  sharedTarget,
} from "@avazal/schema/shared/api";
import type { Task, TaskField, TaskSource } from "@avazal/schema/tasks/tasks";
import type { HttpApiError } from "@effect/platform";
import { Array as Arr, Clock, Context, Effect, Layer, Option } from "effect";
import { notFound } from "../../http/api-errors";
import type { CanvasSnapshot } from "../../repositories/canvas-snapshots";
import {
  makeSharedPlaces,
  type SharedPlace,
  type SlackSeat,
} from "../../repositories/shared-places";
import { docBlocks } from "./canvas-doc";
import { CanvasSnapshots, CanvasSnapshotsLive } from "./canvas-snapshots";
import {
  cardOf,
  reachOf,
  type SharedReach,
  sharerSlackUrlOf,
} from "./shared-access";
import { makeSharedRuns, sharedRunId } from "./shared-runs";
import { syncedList } from "./synced-list";

export interface SharedWriter {
  readonly conversationId: ConversationId;
  readonly session: Session;
}

export interface SharedVisit {
  readonly reach: SharedReach;
  readonly role: SharedRole;
  readonly writer: Option.Option<SharedWriter>;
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

type Resolution = SharedObject | SharedRun | SharedDoc | SharedCard;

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

const LINK: SharedRole = { _tag: "Link" };

type ListTarget = Exclude<SharedTarget, { readonly _tag: "Canvas" }>;

const frameOf = (
  { reach, role }: SharedVisit,
  partnerTeamName: Option.Option<string>
) => ({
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
  ...Option.match(reach.place.sharerName, {
    onNone: () => ({}),
    onSome: (sharerName) => ({ sharerName }),
  }),
});

const objectOf = (
  target: ListTarget,
  frame: ReturnType<typeof frameOf>,
  title: string
): SharedObject =>
  target._tag === "List"
    ? { _tag: "List", ...frame, fileId: target.fileId, title }
    : {
        _tag: "Item",
        ...frame,
        fileId: target.fileId,
        itemId: target.itemId,
        title,
      };

const docOf = (
  frame: ReturnType<typeof frameOf>,
  place: SharedPlace,
  canvas: CanvasSnapshot,
  authorName: string
): SharedDoc => ({
  _tag: "Doc",
  ...frame,
  fileId: place.fileId,
  title: place.title,
  authorName,
  editedAt: canvas.editedAt,
  snapshotAt: canvas.snapshotAt,
  blocks: docBlocks(canvas.html),
});

export const SharedObjectsLive = Layer.effect(
  SharedObjects,
  Effect.gen(function* () {
    const places = yield* makeSharedPlaces;
    const runs = yield* makeSharedRuns;
    const jobs = yield* ChatJobs;
    const membership = yield* Membership;
    const snapshots = yield* CanvasSnapshots;
    const surfaces = yield* ChatSurfaces;

    const titleOf = (target: ListTarget, place: SharedPlace) =>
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
              ? Option.some({
                  conversationId: reach.host.id,
                  session: { organizationId: home.organizationId, userId },
                })
              : Option.none(),
          })),
        })
      );

    const partnerWriter = (
      userId: UserId,
      reach: SharedReach,
      seat: SlackSeat
    ) =>
      Effect.flatMap(
        places.partnerRoute(userId, reach.place, reach.host, seat),
        Option.match({
          onNone: () => Effect.succeedNone,
          onSome: (route) =>
            Effect.map(
              membership.lookup(
                userId,
                OrganizationId.make(route.organizationId)
              ),
              Option.as<SharedWriter>({
                conversationId: route.conversationId,
                session: { organizationId: route.organizationId, userId },
              })
            ),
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
            Effect.zipWith(
              places.teamName(reach.place, seat),
              partnerWriter(guest.userId, reach, seat),
              (teamName, writer): Standing => ({
                closed: "request",
                place: reach.place,
                visit: Option.some({
                  reach,
                  role: { _tag: "Guest", teamName },
                  writer,
                }),
              }),
              { concurrent: true }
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
      const guest = asGuest(Guest.make({ userId }), found);
      return Effect.flatMap(
        homeOf(userId, found),
        Option.match({
          onNone: () => guest,
          onSome: (home) =>
            Effect.flatMap(asMember(userId, home), (member) =>
              Option.isSome(member.visit)
                ? Effect.succeed(member)
                : Effect.map(guest, (seated) =>
                    Option.isSome(seated.visit) ? seated : member
                  )
            ),
        })
      );
    };

    const asLink = (
      found: Arr.NonEmptyReadonlyArray<SharedPlace>,
      token: string
    ) =>
      Effect.map(
        Effect.forEach(found, (place) =>
          Effect.map(snapshots.linkGrant(place, token), (grant) =>
            Option.flatMap(grant, () =>
              Option.fromNullable(
                place.hosts.find((host) => host.kind === "channel") ??
                  place.hosts[0]
              )
            ).pipe(Option.map((host) => ({ host, place })))
          )
        ),
        (linked) =>
          Option.map(
            Arr.head(Arr.getSomes(linked)),
            ({ host, place }): Standing => ({
              closed: "sign_in",
              place,
              visit: Option.some({
                reach: { host, place, seat: Option.none() },
                role: LINK,
                writer: Option.none(),
              }),
            })
          )
      );

    const canvasStanding = (
      visitor: SharedVisitor,
      found: Arr.NonEmptyReadonlyArray<SharedPlace>,
      link: string | undefined
    ) =>
      Effect.flatMap(standing(visitor, found), (seen) =>
        Option.isSome(seen.visit) || link === undefined
          ? Effect.succeed(seen)
          : Effect.map(
              asLink(found, link),
              Option.getOrElse(() => seen)
            )
      );

    const liveCanvas = (writer: SharedWriter, reach: SharedReach) =>
      surfaces
        .canvas(writer.session, writer.conversationId, reach.place.fileId)
        .pipe(
          Effect.flatMap((canvas) =>
            Effect.map(
              Clock.currentTimeMillis,
              (now): CanvasSnapshot => ({
                html: canvas.html,
                editedAt: canvas.editedAt,
                editedBy: canvas.editedBy,
                snapshotAt: new Date(now),
              })
            )
          ),
          Effect.option
        );

    const canvasOf = ({ reach, role, writer }: SharedVisit) =>
      Effect.flatMap(
        Option.match(
          Option.filter(writer, () => role._tag === "Member"),
          {
            onNone: () => Effect.succeedNone,
            onSome: (found) => liveCanvas(found, reach),
          }
        ),
        Option.match({
          onNone: () => snapshots.read(reach.place),
          onSome: (canvas) => Effect.succeedSome(canvas),
        })
      );

    const authorOf = (place: SharedPlace, canvas: CanvasSnapshot) =>
      Effect.map(
        canvas.editedBy === null
          ? Effect.succeedNone
          : places.memberName(place, canvas.editedBy),
        (name) =>
          Option.orElse(name, () => place.sharerName).pipe(
            Option.getOrElse(() => place.workspaceName)
          )
      );

    const resolveCanvas = (
      visitor: SharedVisitor,
      target: SharedTarget,
      link: string | undefined
    ) =>
      Effect.gen(function* () {
        const found = yield* places.places(target.fileId, "canvas");
        if (!Arr.isNonEmptyReadonlyArray(found)) {
          return GONE;
        }
        const { closed, place, visit } = yield* canvasStanding(
          visitor,
          found,
          link
        );
        if (Option.isNone(visit)) {
          return cardOf(closed, target, place);
        }
        const canvas = yield* canvasOf(visit.value);
        if (Option.isNone(canvas)) {
          yield* snapshots.request(place.workspaceId, place.fileId);
          return cardOf("pending", target, place);
        }
        const frame = frameOf(visit.value, yield* partnerOf(visit.value));
        const author = yield* authorOf(place, canvas.value);
        return docOf(frame, place, canvas.value, author);
      });

    const partnerOf = ({ reach, role }: SharedVisit) =>
      role._tag === "Member"
        ? places.partnerTeamName(reach.place, reach.host)
        : Effect.succeedNone;

    const resolveList = (visitor: SharedVisitor, target: ListTarget) =>
      Effect.gen(function* () {
        const found = yield* places.places(target.fileId, "list");
        if (!Arr.isNonEmptyReadonlyArray(found)) {
          return GONE;
        }
        const { closed, place, visit } = yield* standing(visitor, found);
        const title = yield* titleOf(target, place);
        if (Option.isNone(title)) {
          return GONE;
        }
        if (Option.isNone(visit)) {
          return cardOf(closed, target, place);
        }
        const frame = frameOf(visit.value, yield* partnerOf(visit.value));
        return objectOf(target, frame, title.value);
      });

    const resolveTarget = (
      visitor: SharedVisitor,
      id: string,
      link: string | undefined
    ) =>
      Option.match(sharedTarget(id), {
        onNone: (): Effect.Effect<Resolution> => Effect.succeed(GONE),
        onSome: (target): Effect.Effect<Resolution> =>
          target._tag === "Canvas"
            ? resolveCanvas(visitor, target, link)
            : resolveList(visitor, target),
      });

    const resolve: SharedObjectsShape["resolve"] = (visitor, id, link) =>
      Option.match(sharedRunId(id), {
        onNone: () => resolveTarget(visitor, id, link),
        onSome: (run): Effect.Effect<Resolution> => runs.resolve(visitor, run),
      }).pipe(Effect.withSpan("SharedObjects.resolve"));

    const visit: SharedObjectsShape["visit"] = (visitor, fileId) =>
      Effect.gen(function* () {
        const found = yield* places.places(fileId, "list");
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
