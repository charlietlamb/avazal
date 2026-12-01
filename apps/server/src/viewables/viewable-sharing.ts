import { Artifacts } from "@avazal/agents/services/artifacts";
import { Membership } from "@avazal/auth/membership/membership";
import { Database } from "@avazal/db/client";
import { viewableShare } from "@avazal/db/schema";
import type { Member } from "@avazal/schema/principal";
import { refKey } from "@avazal/schema/refs/object-ref";
import { ObjectRefs } from "@avazal/schema/refs/object-refs";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { viewableRef } from "@avazal/schema/refs/viewable";
import {
  ShareToken,
  type ViewableAccess,
  type ViewableKey,
  type ViewableLevel,
} from "@avazal/schema/refs/viewable-share";
import { and, eq } from "drizzle-orm";
import {
  Array as Arr,
  Cause,
  Clock,
  Context,
  Data,
  Effect,
  Encoding,
  Layer,
  Option,
} from "effect";

export interface SharedObject<S extends ObjectSummary = ObjectSummary> {
  readonly summary: S;
  readonly viewer: Member;
}

export class LevelNotOffered extends Data.TaggedError("LevelNotOffered")<{
  readonly level: ViewableLevel;
}> {}

type Visible<A> = Effect.Effect<A, Cause.NoSuchElementException>;

export class ViewableSharing extends Context.Tag(
  "@avazal/server/ViewableSharing"
)<
  ViewableSharing,
  {
    readonly access: (
      viewer: Member,
      id: ViewableKey
    ) => Visible<ViewableAccess>;
    readonly setLevel: (
      viewer: Member,
      id: ViewableKey,
      level: ViewableLevel
    ) => Effect.Effect<
      ViewableAccess,
      Cause.NoSuchElementException | LevelNotOffered
    >;
    readonly resetLink: (
      viewer: Member,
      id: ViewableKey
    ) => Visible<ViewableAccess>;
    readonly open: (token: ShareToken) => Visible<SharedObject>;
  }
>() {}

const TOKEN_BYTES = 24;

const CHAT_LEVELS: readonly ViewableLevel[] = ["org", "public"];
const OWNER_LEVELS: readonly ViewableLevel[] = ["private", "org", "public"];

const newToken = Effect.sync(() =>
  ShareToken.make(
    Encoding.encodeBase64Url(
      crypto.getRandomValues(new Uint8Array(TOKEN_BYTES))
    )
  )
);

export const ViewableSharingLive = Layer.effect(
  ViewableSharing,
  Effect.gen(function* () {
    const db = yield* Database;
    const refs = yield* ObjectRefs;
    const membership = yield* Membership;
    const artifacts = yield* Artifacts;

    const visible = (viewer: Member, id: string) =>
      Effect.flatMap(Option.fromNullable(viewableRef(id)), (ref) =>
        refs
          .summaries(viewer, [ref])
          .pipe(
            Effect.flatMap((found) =>
              Option.fromNullable(found.get(refKey(ref)))
            )
          )
      );

    const artifactOf = (viewer: Member, summary: ObjectSummary) =>
      summary._tag === "Artifact"
        ? Effect.map(artifacts.rows(viewer, [summary.id]), Arr.head)
        : Effect.succeedNone;

    const byViewable = (viewer: Member, id: ViewableKey) =>
      and(
        eq(viewableShare.organizationId, viewer.organizationId),
        eq(viewableShare.viewableId, id)
      );

    const shareOf = (viewer: Member, id: ViewableKey) =>
      Effect.promise(() =>
        db
          .select({
            token: viewableShare.token,
            enabledBy: viewableShare.enabledBy,
            enabledAt: viewableShare.enabledAt,
          })
          .from(viewableShare)
          .where(byViewable(viewer, id))
      ).pipe(Effect.map((rows) => Option.getOrNull(Arr.head(rows))));

    const resolve = (viewer: Member, id: ViewableKey) =>
      Effect.gen(function* () {
        const summary = yield* visible(viewer, id);
        const artifact = Option.getOrNull(yield* artifactOf(viewer, summary));
        const share = yield* shareOf(viewer, id);
        const owner = artifact?.ownerId ?? null;
        const access: ViewableAccess = {
          level: share === null ? (artifact?.visibility ?? "org") : "public",
          levels:
            owner !== null && owner === viewer.userId
              ? OWNER_LEVELS
              : CHAT_LEVELS,
          owner,
          share,
        };
        return { access, artifactId: artifact?.id ?? null };
      });

    const access = (viewer: Member, id: ViewableKey) =>
      resolve(viewer, id).pipe(
        Effect.map((resolved) => resolved.access),
        Effect.withSpan("ViewableSharing.access")
      );

    const publish = (viewer: Member, id: ViewableKey) =>
      Effect.gen(function* () {
        const token = yield* newToken;
        const enabledAt = new Date(yield* Clock.currentTimeMillis);
        yield* Effect.promise(() =>
          db
            .insert(viewableShare)
            .values({
              token,
              organizationId: viewer.organizationId,
              viewableId: id,
              enabledBy: viewer.userId,
              enabledAt,
            })
            .onConflictDoNothing()
        );
      });

    const unpublish = (viewer: Member, id: ViewableKey) =>
      Effect.promise(() =>
        db.delete(viewableShare).where(byViewable(viewer, id))
      );

    const setLevel = Effect.fn("ViewableSharing.setLevel")(
      function* (viewer: Member, id: ViewableKey, level: ViewableLevel) {
        const { access: current, artifactId } = yield* resolve(viewer, id);
        if (!current.levels.includes(level)) {
          return yield* new LevelNotOffered({ level });
        }
        if (artifactId !== null) {
          const visibility = level === "private" ? "private" : "org";
          if (
            !(yield* artifacts.setVisibility(viewer, artifactId, visibility))
          ) {
            return yield* new Cause.NoSuchElementException();
          }
        }
        yield* level === "public" ? publish(viewer, id) : unpublish(viewer, id);
        return yield* access(viewer, id);
      },
      (effect, _viewer, id, level) =>
        Effect.annotateLogs(effect, { viewableId: id, level })
    );

    const resetLink = Effect.fn("ViewableSharing.resetLink")(
      function* (viewer: Member, id: ViewableKey) {
        const current = yield* access(viewer, id);
        if (current.share === null) {
          return yield* new Cause.NoSuchElementException();
        }
        const token = yield* newToken;
        const enabledAt = new Date(yield* Clock.currentTimeMillis);
        yield* Effect.promise(() =>
          db
            .update(viewableShare)
            .set({ token, enabledBy: viewer.userId, enabledAt })
            .where(byViewable(viewer, id))
        );
        return yield* access(viewer, id);
      },
      (effect, _viewer, id) => Effect.annotateLogs(effect, { viewableId: id })
    );

    const open = Effect.fn("ViewableSharing.open")(function* (
      token: ShareToken
    ) {
      const row = yield* Effect.promise(() =>
        db.select().from(viewableShare).where(eq(viewableShare.token, token))
      ).pipe(Effect.flatMap(Arr.head));
      const viewer = yield* membership
        .lookup(row.enabledBy, row.organizationId as Member["organizationId"])
        .pipe(Effect.flatten);
      const summary = yield* visible(viewer, row.viewableId);
      return { viewer, summary };
    });

    return ViewableSharing.of({ access, setLevel, resetLink, open });
  })
);
