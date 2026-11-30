import { linkTokenHash } from "@avazal/access/link-token";
import type { CanvasChange } from "@avazal/chat-sync/services/surfaces/canvas-changes";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { JobQueue } from "@avazal/jobs";
import { retryEnqueue } from "@avazal/jobs/retry-enqueue";
import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { RateLimited } from "@avazal/schema/providers/errors";
import {
  Array as Arr,
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import {
  type CanvasGrant,
  type CanvasScope,
  type CanvasSnapshot,
  makeCanvasSnapshotRows,
} from "../../repositories/canvas-snapshots";
import {
  makeSharedPlaces,
  type SharedPlace,
} from "../../repositories/shared-places";
import { canvasSnapshotEnqueuer } from "./canvas-snapshot-job";

export const MAX_CANVAS_HTML = 1_000_000;

export interface CanvasSnapshotsShape {
  readonly changed: (change: CanvasChange) => Effect.Effect<void>;
  readonly linkGrant: (
    place: SharedPlace,
    token: string
  ) => Effect.Effect<Option.Option<CanvasGrant>>;
  readonly read: (
    place: SharedPlace
  ) => Effect.Effect<Option.Option<CanvasSnapshot>>;
  readonly refresh: (
    workspaceId: ChatWorkspaceId,
    fileId: ExternalId
  ) => Effect.Effect<void, RateLimited | CanvasSnapshotFailed>;
  readonly request: (
    workspaceId: ChatWorkspaceId,
    fileId: ExternalId
  ) => Effect.Effect<void>;
}

class CanvasSnapshotFailed extends Schema.TaggedError<CanvasSnapshotFailed>()(
  "CanvasSnapshotFailed",
  { reason: Schema.String }
) {}

export class CanvasSnapshots extends Context.Tag(
  "@avazal/server/CanvasSnapshots"
)<CanvasSnapshots, CanvasSnapshotsShape>() {}

const scopeOf = (place: SharedPlace): CanvasScope => ({
  organizationId: place.organizationId,
  workspaceId: place.workspaceId,
  fileId: place.fileId,
});

export const CanvasSnapshotsLive = Layer.effect(
  CanvasSnapshots,
  Effect.gen(function* () {
    const rows = yield* makeCanvasSnapshotRows;
    const places = yield* makeSharedPlaces;
    const enqueue = canvasSnapshotEnqueuer(yield* JobQueue);
    const surfaces = yield* ChatSurfaces;

    const request: CanvasSnapshotsShape["request"] = (workspaceId, fileId) =>
      retryEnqueue("canvas snapshot", () =>
        enqueue({ _tag: "SnapshotCanvas", workspaceId, fileId })
      ).pipe(
        Effect.annotateLogs({ workspaceId, fileId }),
        Effect.withSpan("CanvasSnapshots.request")
      );

    const sharerOf = (place: SharedPlace, grants: readonly CanvasGrant[]) =>
      Effect.gen(function* () {
        const granters = Arr.filterMap(grants, (grant) =>
          Option.fromNullable(grant.grantedBy)
        );
        const accounts = yield* rows.sharerAccounts(
          place.workspaceId,
          granters,
          place.sharerId
        );
        const account = Arr.findFirst(granters, (userId) =>
          Arr.findFirst(accounts, (found) => found.userId === userId)
        ).pipe(
          Option.orElse(() =>
            Arr.findFirst(accounts, (found) =>
              Option.contains(place.sharerId, found.memberExternalId)
            )
          )
        );
        return Option.flatMap(account, (sharer) =>
          Option.map(
            Arr.findFirst(place.hosts, (host) =>
              host.roster.has(sharer.memberExternalId)
            ).pipe(Option.orElse(() => Arr.head(place.hosts))),
            (host) => ({
              host,
              session: {
                organizationId: place.organizationId,
                userId: sharer.userId,
              },
            })
          )
        );
      });

    const fetchAndSeal = (place: SharedPlace) =>
      Effect.gen(function* () {
        const scope = scopeOf(place);
        const grants = yield* rows.liveCanvasGrants(scope);
        const shared =
          Arr.isNonEmptyReadonlyArray(grants) ||
          (yield* places.hasOutsiders(place));
        if (!shared) {
          return yield* rows.clear(scope);
        }
        const sharer = yield* sharerOf(place, grants);
        if (Option.isNone(sharer)) {
          return yield* Effect.logError(
            "canvas snapshot skipped, no sharer has Slack connected"
          );
        }
        const { host, session } = sharer.value;
        const canvas = yield* surfaces.canvas(session, host.id, place.fileId);
        if (canvas.html.length > MAX_CANVAS_HTML) {
          return yield* Effect.logError(
            "canvas snapshot skipped, canvas is too large"
          ).pipe(Effect.annotateLogs({ length: canvas.html.length }));
        }
        const now = new Date(yield* Clock.currentTimeMillis);
        yield* rows.write(scope, canvas, now);
      });

    const refresh: CanvasSnapshotsShape["refresh"] = (workspaceId, fileId) =>
      Effect.gen(function* () {
        const place = Arr.findFirst(
          yield* places.places(fileId, "canvas"),
          (found) => found.workspaceId === workspaceId
        );
        if (Option.isSome(place)) {
          yield* fetchAndSeal(place.value);
        }
      }).pipe(
        Effect.catchTags({
          WriteNotFound: () =>
            Effect.logError(
              "canvas snapshot skipped, the sharer can't see the canvas"
            ),
          Rejected: (error) =>
            error.retryAfterSeconds === undefined
              ? Effect.logError("canvas snapshot failed").pipe(
                  Effect.annotateLogs({ reason: error.reason }),
                  Effect.zipRight(
                    error.reconnect === true
                      ? Effect.void
                      : Effect.fail(
                          new CanvasSnapshotFailed({ reason: error.reason })
                        )
                  )
                )
              : Effect.fail(
                  new RateLimited({
                    retryAfter: Duration.seconds(error.retryAfterSeconds),
                  })
                ),
        }),
        Effect.annotateLogs({ workspaceId, fileId }),
        Effect.withSpan("CanvasSnapshots.refresh")
      );

    const changed: CanvasSnapshotsShape["changed"] = (change) =>
      Effect.gen(function* () {
        const scope = {
          organizationId: change.organizationId,
          workspaceId: change.workspaceId,
          fileId: change.fileId,
        };
        const live =
          Arr.isNonEmptyReadonlyArray(yield* rows.liveCanvasGrants(scope)) ||
          (yield* rows.snapshotted(scope));
        if (live) {
          yield* request(change.workspaceId, change.fileId);
        }
      }).pipe(Effect.withSpan("CanvasSnapshots.changed"));

    const linkGrant: CanvasSnapshotsShape["linkGrant"] = (place, token) =>
      Effect.map(rows.liveCanvasGrants(scopeOf(place)), (grants) => {
        const hash = linkTokenHash(token);
        return Arr.findFirst(
          grants,
          (grant) => grant.level === "view" && grant.linkTokenHash === hash
        );
      });

    return CanvasSnapshots.of({
      changed,
      linkGrant,
      read: (place) => rows.load(scopeOf(place)),
      refresh,
      request,
    });
  })
);
