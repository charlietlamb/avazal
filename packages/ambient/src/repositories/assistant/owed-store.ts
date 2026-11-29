import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  ambientFeedback,
  chatAccount,
  chatMembership,
  chatMessage,
  member as memberTable,
  user,
} from "@avazal/db/schema";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { TrackStage } from "@avazal/schema/assistant/tracking";
import type { Member } from "@avazal/schema/principal";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { Context, Effect, Layer, Option } from "effect";
import { type OwedDetail, owedDetails } from "./owed-details";
import { type CandidateQuery, candidateQuery, stageOf } from "./owed-query";

export interface OwedCandidate {
  readonly askedAt: Date;
  readonly authorExternalId: string | null;
  readonly claimedBy: string | null;
  readonly ref: MessageRef;
  readonly stage: TrackStage;
  readonly teamReplied: boolean;
  readonly threadRootId: string | null;
  readonly viewerReplied: boolean;
  readonly workspaceId: string;
}

interface OwedPlace {
  readonly accountId: string;
  readonly workspaceId: string;
}

export interface OwedStoreShape {
  readonly candidates: (
    viewer: Member,
    query: CandidateQuery
  ) => Effect.Effect<readonly OwedCandidate[]>;
  readonly details: (
    viewer: Member,
    refs: readonly MessageRef[]
  ) => Effect.Effect<ReadonlyMap<string, OwedDetail>>;
  readonly feedback: (
    viewer: Member,
    ref: MessageRef,
    kind: "not_mine" | "not_ask",
    at: Date
  ) => Effect.Effect<void>;
  readonly names: (
    organizationId: string,
    memberIds: readonly string[]
  ) => Effect.Effect<ReadonlyMap<string, string>>;
  readonly place: (
    viewer: Member,
    ref: MessageRef
  ) => Effect.Effect<Option.Option<OwedPlace>>;
}

export class OwedStore extends Context.Tag("@avazal/ambient/OwedStore")<
  OwedStore,
  OwedStoreShape
>() {}

export const OwedStoreLive = Layer.effect(
  OwedStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const accountsOf = (viewer: Member) =>
      Effect.promise(() =>
        db
          .select({
            id: chatAccount.id,
            memberId: chatAccount.memberExternalId,
          })
          .from(chatAccount)
          .where(
            and(
              eq(chatAccount.organizationId, viewer.organizationId),
              eq(chatAccount.userId, viewer.userId)
            )
          )
      );

    const candidates = (viewer: Member, query: CandidateQuery) =>
      Effect.gen(function* () {
        const accounts = yield* accountsOf(viewer);
        if (accounts.length === 0) {
          return [];
        }
        const rows = yield* Effect.promise(() =>
          candidateQuery(db, viewer, accounts, query)
        );
        return rows.map(
          (row): OwedCandidate => ({
            ref: {
              source: "chat",
              conversationId: row.conversationId,
              id: row.messageId,
            },
            workspaceId: row.workspaceId,
            askedAt: row.askedAt,
            threadRootId: row.threadRootId,
            authorExternalId: row.authorExternalId,
            claimedBy: row.state === "claimed" ? row.claimedBy : null,
            stage: stageOf(row),
            viewerReplied: row.viewerReplied,
            teamReplied: row.teamReplied,
          })
        );
      }).pipe(Effect.withSpan("OwedStore.candidates"));

    const details = (viewer: Member, refs: readonly MessageRef[]) =>
      owedDetails(db, sealed, viewer, refs).pipe(
        Effect.withSpan("OwedStore.details")
      );

    const names = (organizationId: string, memberIds: readonly string[]) =>
      memberIds.length === 0
        ? Effect.succeed(new Map<string, string>())
        : Effect.promise(() =>
            db
              .select({ id: memberTable.id, name: user.name })
              .from(memberTable)
              .innerJoin(user, eq(user.id, memberTable.userId))
              .where(
                and(
                  eq(memberTable.organizationId, organizationId),
                  inArray(memberTable.id, [...memberIds])
                )
              )
          ).pipe(
            Effect.map(
              (rows) => new Map(rows.map(({ id, name }) => [id, name]))
            ),
            Effect.withSpan("OwedStore.names")
          );

    const place = (viewer: Member, ref: MessageRef) =>
      Effect.promise(() =>
        db
          .select({
            accountId: chatMembership.accountId,
            workspaceId: chatMessage.workspaceId,
          })
          .from(chatMessage)
          .innerJoin(
            chatMembership,
            eq(chatMembership.conversationId, chatMessage.conversationId)
          )
          .innerJoin(chatAccount, eq(chatAccount.id, chatMembership.accountId))
          .where(
            and(
              eq(chatMessage.organizationId, viewer.organizationId),
              eq(chatMessage.conversationId, ref.conversationId),
              eq(chatMessage.externalId, ref.id),
              isNull(chatMessage.deletedAt),
              eq(chatAccount.userId, viewer.userId),
              isNull(chatMembership.leftAt)
            )
          )
          .limit(1)
      ).pipe(
        Effect.map((rows) => Option.fromNullable(rows[0])),
        Effect.withSpan("OwedStore.place")
      );

    const feedback = (
      viewer: Member,
      ref: MessageRef,
      kind: "not_mine" | "not_ask",
      at: Date
    ) =>
      Effect.promise(() =>
        db
          .insert(ambientFeedback)
          .values({
            id: `afb_${kind}_${viewer.userId}_${ref.conversationId}_${ref.id}`,
            organizationId: viewer.organizationId,
            messageSource: ref.source,
            conversationId: ref.conversationId,
            messageId: ref.id,
            userId: viewer.userId,
            kind,
            createdAt: at,
          })
          .onConflictDoNothing()
      ).pipe(Effect.asVoid, Effect.withSpan("OwedStore.feedback"));

    return OwedStore.of({ candidates, details, feedback, names, place });
  })
);
