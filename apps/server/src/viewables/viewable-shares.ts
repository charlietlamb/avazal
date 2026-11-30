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
  type ViewableKey,
  type ViewableShare,
} from "@avazal/schema/refs/viewable-share";
import { and, eq } from "drizzle-orm";
import {
  Array as Arr,
  type Cause,
  Clock,
  Context,
  Effect,
  Encoding,
  Layer,
  Option,
} from "effect";

export interface SharedObject<S extends ObjectSummary = ObjectSummary> {
  readonly summary: S;
  readonly viewer: Member;
}

type Visible<A> = Effect.Effect<A, Cause.NoSuchElementException>;

export class ViewableShares extends Context.Tag(
  "@avazal/server/ViewableShares"
)<
  ViewableShares,
  {
    readonly current: (
      viewer: Member,
      id: ViewableKey
    ) => Visible<ViewableShare | null>;
    readonly enable: (
      viewer: Member,
      id: ViewableKey
    ) => Visible<ViewableShare>;
    readonly disable: (viewer: Member, id: ViewableKey) => Visible<void>;
    readonly open: (token: ShareToken) => Visible<SharedObject>;
  }
>() {}

const TOKEN_BYTES = 24;

const newToken = Effect.sync(() =>
  ShareToken.make(
    Encoding.encodeBase64Url(
      crypto.getRandomValues(new Uint8Array(TOKEN_BYTES))
    )
  )
);

const shareOf = ({
  token,
  enabledBy,
  enabledAt,
}: typeof viewableShare.$inferSelect): ViewableShare => ({
  token,
  enabledBy,
  enabledAt,
});

export const ViewableSharesLive = Layer.effect(
  ViewableShares,
  Effect.gen(function* () {
    const db = yield* Database;
    const refs = yield* ObjectRefs;
    const membership = yield* Membership;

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

    const find = (viewer: Member, id: ViewableKey) =>
      Effect.promise(() =>
        db
          .select()
          .from(viewableShare)
          .where(
            and(
              eq(viewableShare.organizationId, viewer.organizationId),
              eq(viewableShare.viewableId, id)
            )
          )
      ).pipe(Effect.map((rows) => Arr.head(rows).pipe(Option.map(shareOf))));

    const current = (viewer: Member, id: ViewableKey) =>
      visible(viewer, id).pipe(
        Effect.zipRight(find(viewer, id)),
        Effect.map(Option.getOrNull),
        Effect.withSpan("ViewableShares.current")
      );

    const enable = Effect.fn("ViewableShares.enable")(function* (
      viewer: Member,
      id: ViewableKey
    ) {
      yield* visible(viewer, id);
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
      return yield* find(viewer, id).pipe(Effect.flatten);
    });

    const disable = (viewer: Member, id: ViewableKey) =>
      visible(viewer, id).pipe(
        Effect.zipRight(
          Effect.promise(() =>
            db
              .delete(viewableShare)
              .where(
                and(
                  eq(viewableShare.organizationId, viewer.organizationId),
                  eq(viewableShare.viewableId, id)
                )
              )
          )
        ),
        Effect.asVoid,
        Effect.withSpan("ViewableShares.disable")
      );

    const open = Effect.fn("ViewableShares.open")(function* (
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

    return ViewableShares.of({ current, enable, disable, open });
  })
);
