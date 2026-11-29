import { Database } from "@avazal/db/client";
import { ambientFeedback, brainLink } from "@avazal/db/schema";
import type { Probability } from "@avazal/schema/ai/probability";
import {
  Link,
  type LinkBasis,
  LinkId,
  type LinkKind,
} from "@avazal/schema/ambient/links";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import { ObjectRef, type RefKey, refKey } from "@avazal/schema/refs/object-ref";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, Schema } from "effect";
import { messageOf } from "../domain/links/message-object";

export interface NewLink {
  readonly basis: LinkBasis;
  readonly by: string | null;
  readonly confidence?: Probability;
  readonly from: ObjectRef;
  readonly kind: LinkKind;
  readonly organizationId: string;
  readonly to: ObjectRef;
}

export interface LinkStoreShape {
  readonly add: (link: NewLink, at: Date) => Effect.Effect<Link>;
  readonly touching: (
    organizationId: string,
    keys: readonly RefKey[]
  ) => Effect.Effect<readonly Link[]>;
  readonly undo: (
    organizationId: string,
    id: LinkId,
    by: string,
    at: Date
  ) => Effect.Effect<boolean>;
}

export class LinkStore extends Context.Tag("@avazal/ambient/LinkStore")<
  LinkStore,
  LinkStoreShape
>() {}

type Row = typeof brainLink.$inferSelect;

const decodeLink = Schema.decodeUnknownSync(Link);
const encodeRef = Schema.encodeSync(ObjectRef);

const linkOf = (row: Row): Link =>
  decodeLink({
    id: row.id,
    from: row.fromRef,
    to: row.toRef,
    kind: row.kind,
    basis: row.basis,
    confidence: row.confidence ?? undefined,
    undoneAt: row.undoneAt?.toISOString(),
  });

export const LinkStoreLive = Layer.effect(
  LinkStore,
  Effect.gen(function* () {
    const db = yield* Database;

    const add = (link: NewLink, at: Date) =>
      Effect.gen(function* () {
        const id = yield* makeBrandedId(LinkId, "blnk");
        const fromKey = refKey(link.from);
        const toKey = refKey(link.to);
        yield* Effect.promise(() =>
          db
            .insert(brainLink)
            .values({
              id,
              organizationId: link.organizationId,
              fromKey,
              toKey,
              fromRef: encodeRef(link.from),
              toRef: encodeRef(link.to),
              kind: link.kind,
              basis: link.basis,
              confidence: link.confidence ?? null,
              policyVersion: DEFAULT_AMBIENT_POLICY.version,
              createdBy: link.by,
              createdAt: at,
            })
            .onConflictDoNothing()
        );
        const rows = yield* Effect.promise(() =>
          db
            .select()
            .from(brainLink)
            .where(
              and(
                eq(brainLink.organizationId, link.organizationId),
                eq(brainLink.fromKey, fromKey),
                eq(brainLink.toKey, toKey),
                eq(brainLink.kind, link.kind)
              )
            )
            .limit(1)
        );
        return linkOf(yield* Arr.head(rows));
      }).pipe(Effect.orDie, Effect.withSpan("LinkStore.add"));

    const touching = (organizationId: string, keys: readonly RefKey[]) =>
      keys.length === 0
        ? Effect.succeed([])
        : Effect.promise(() =>
            db
              .select()
              .from(brainLink)
              .where(
                and(
                  eq(brainLink.organizationId, organizationId),
                  or(
                    inArray(brainLink.fromKey, [...keys]),
                    inArray(brainLink.toKey, [...keys])
                  )
                )
              )
              .orderBy(brainLink.createdAt)
          ).pipe(
            Effect.map(Arr.map(linkOf)),
            Effect.withSpan("LinkStore.touching")
          );

    const undo = (organizationId: string, id: LinkId, by: string, at: Date) =>
      Effect.promise(() =>
        db.transaction(async (tx) => {
          const [row] = await tx
            .update(brainLink)
            .set({ undoneAt: at, undoneBy: by })
            .where(
              and(
                eq(brainLink.organizationId, organizationId),
                eq(brainLink.id, id),
                isNull(brainLink.undoneAt)
              )
            )
            .returning();
          if (row === undefined) {
            return false;
          }
          const message = messageOf(linkOf(row).from);
          if (message !== null) {
            await tx.insert(ambientFeedback).values({
              id: `${id}:unlinked`,
              organizationId,
              messageSource: message.source,
              conversationId: message.conversationId,
              messageId: message.id,
              userId: by,
              linkId: id,
              kind: "unlinked",
              createdAt: at,
            });
          }
          return true;
        })
      ).pipe(Effect.withSpan("LinkStore.undo"));

    return LinkStore.of({ add, touching, undo });
  })
);
