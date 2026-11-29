import { advisoryXactLock } from "@avazal/db/advisory-lock";
import { Database } from "@avazal/db/client";
import { chatConversation, chatTracking, member } from "@avazal/db/schema";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { Session } from "@avazal/schema/principal";
import { and, eq, ne } from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, Option } from "effect";
import type { Tx } from "../db/tx";

export type TrackingRow = typeof chatTracking.$inferSelect;

export interface TrackingRef {
  readonly conversationId: string;
  readonly messageId: string;
  readonly organizationId: string;
}

export interface TrackingPlace {
  readonly shared: boolean;
  readonly workspaceId: string;
}

export interface TrackingChange {
  readonly after: Option.Option<TrackingRow>;
  readonly before: Option.Option<TrackingRow>;
}

const keyOf = (ref: TrackingRef) =>
  and(
    eq(chatTracking.organizationId, ref.organizationId),
    eq(chatTracking.conversationId, ref.conversationId),
    eq(chatTracking.messageId, ref.messageId)
  );

const lockRow = (tx: Tx, ref: TrackingRef) =>
  advisoryXactLock(
    tx,
    `chat-tracking:${ref.organizationId}:${ref.conversationId}:${ref.messageId}`,
    "hashtext"
  );

export class ChatTracking extends Context.Tag("@avazal/chat/ChatTracking")<
  ChatTracking,
  {
    readonly change: (
      ref: TrackingRef,
      next: (row: Option.Option<TrackingRow>) => Option.Option<TrackingRow>
    ) => Effect.Effect<TrackingChange>;
    readonly findByRef: (
      ref: MessageRef
    ) => Effect.Effect<Option.Option<TrackingRow>>;
    readonly byRun: (runId: string) => Effect.Effect<readonly TrackingRow[]>;
    readonly owned: (
      organizationId: string,
      ownerMemberId: string
    ) => Effect.Effect<readonly TrackingRow[]>;
    readonly ownerOf: (
      row: TrackingRow
    ) => Effect.Effect<Option.Option<Session>>;
    readonly placeOf: (
      organizationId: string,
      conversationId: string
    ) => Effect.Effect<Option.Option<TrackingPlace>>;
  }
>() {}

export const ChatTrackingLive = Layer.effect(
  ChatTracking,
  Effect.gen(function* () {
    const db = yield* Database;

    const change = (
      ref: TrackingRef,
      next: (row: Option.Option<TrackingRow>) => Option.Option<TrackingRow>
    ) =>
      Effect.promise(() =>
        db.transaction(async (tx): Promise<TrackingChange> => {
          await lockRow(tx, ref);
          const before = Arr.head(
            await tx.select().from(chatTracking).where(keyOf(ref)).limit(1)
          );
          const after = next(before);
          if (Option.isSome(after)) {
            const { organizationId, conversationId, messageId, ...values } =
              after.value;
            await tx
              .insert(chatTracking)
              .values(after.value)
              .onConflictDoUpdate({
                target: [
                  chatTracking.organizationId,
                  chatTracking.conversationId,
                  chatTracking.messageId,
                ],
                set: values,
              });
          }
          return { before, after };
        })
      ).pipe(
        Effect.withSpan("ChatTracking.change"),
        Effect.annotateLogs({
          conversationId: ref.conversationId,
          messageId: ref.messageId,
        })
      );

    const findByRef = (ref: MessageRef) =>
      Effect.promise(() =>
        db
          .select()
          .from(chatTracking)
          .where(
            and(
              eq(chatTracking.conversationId, ref.conversationId),
              eq(chatTracking.messageId, ref.id)
            )
          )
          .limit(1)
      ).pipe(Effect.map(Arr.head), Effect.withSpan("ChatTracking.findByRef"));

    const byRun = (runId: string) =>
      Effect.promise(() =>
        db.select().from(chatTracking).where(eq(chatTracking.runId, runId))
      ).pipe(Effect.withSpan("ChatTracking.byRun"));

    const owned = (organizationId: string, ownerMemberId: string) =>
      Effect.promise(() =>
        db
          .select()
          .from(chatTracking)
          .where(
            and(
              eq(chatTracking.organizationId, organizationId),
              eq(chatTracking.ownerMemberId, ownerMemberId),
              ne(chatTracking.state, "done")
            )
          )
          .orderBy(chatTracking.openedAt)
      ).pipe(Effect.withSpan("ChatTracking.owned"));

    const ownerOf = ({ ownerMemberId, organizationId }: TrackingRow) =>
      ownerMemberId === null
        ? Effect.succeedNone
        : Effect.promise(() =>
            db
              .select({ userId: member.userId })
              .from(member)
              .where(
                and(
                  eq(member.id, ownerMemberId),
                  eq(member.organizationId, organizationId)
                )
              )
              .limit(1)
          ).pipe(
            Effect.map((rows) =>
              Option.map(Arr.head(rows), ({ userId }) => ({
                organizationId,
                userId,
              }))
            ),
            Effect.withSpan("ChatTracking.ownerOf")
          );

    const placeOf = (organizationId: string, conversationId: string) =>
      Effect.promise(() =>
        db
          .select({
            workspaceId: chatConversation.workspaceId,
            shared: chatConversation.shared,
          })
          .from(chatConversation)
          .where(
            and(
              eq(chatConversation.organizationId, organizationId),
              eq(chatConversation.id, conversationId)
            )
          )
          .limit(1)
      ).pipe(
        Effect.map((rows) =>
          Option.map(Arr.head(rows), ({ workspaceId, shared }) => ({
            workspaceId,
            shared: shared !== "none",
          }))
        ),
        Effect.withSpan("ChatTracking.placeOf")
      );

    return ChatTracking.of({
      change,
      findByRef,
      byRun,
      owned,
      ownerOf,
      placeOf,
    });
  })
);
