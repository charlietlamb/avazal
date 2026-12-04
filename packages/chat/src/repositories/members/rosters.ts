import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatConversationMember,
  chatMember,
  chatWorkspace,
} from "@avazal/db/schema";
import { tracedQuery } from "@avazal/db-client/traced-query";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { and, eq, inArray, notInArray } from "drizzle-orm";
import { Context, Effect, Layer, Schema } from "effect";
import { RosterSnapshot } from "../../domain/members/roster";
import { NOT_PEOPLE } from "./directory";

export interface RostersShape {
  readonly rosters: (
    organizationId: string,
    workspaceId: ChatWorkspaceId,
    conversationIds: readonly ConversationId[]
  ) => Effect.Effect<RosterSnapshot>;
}

export class Rosters extends Context.Tag("@avazal/chat/Rosters")<
  Rosters,
  RostersShape
>() {}

const traced = tracedQuery("Rosters");

const decodeSnapshot = Schema.decodeUnknown(RosterSnapshot);

export const RostersLive = Layer.effect(
  Rosters,
  Effect.gen(function* () {
    const db = yield* Database;

    const homeOrg = (organizationId: string, workspaceId: ChatWorkspaceId) =>
      traced("workspace")(() =>
        db
          .select({ externalId: chatWorkspace.externalId })
          .from(chatWorkspace)
          .where(
            and(
              eq(chatWorkspace.id, workspaceId),
              eq(chatWorkspace.organizationId, organizationId)
            )
          )
      ).pipe(
        Effect.flatMap(([row]) =>
          row === undefined
            ? Effect.dieMessage("Unknown workspace")
            : Effect.succeed(row.externalId)
        )
      );

    const places = (
      organizationId: string,
      workspaceId: ChatWorkspaceId,
      conversationIds: readonly ConversationId[]
    ) =>
      conversationIds.length === 0
        ? Effect.succeed([])
        : traced("places")(() =>
            db
              .select({
                conversationId: chatConversation.id,
                kind: chatConversation.kind,
                shared: chatConversation.shared,
              })
              .from(chatConversation)
              .where(
                and(
                  eq(chatConversation.organizationId, organizationId),
                  eq(chatConversation.workspaceId, workspaceId),
                  inArray(chatConversation.id, [...conversationIds])
                )
              )
          );

    const members = (
      organizationId: string,
      workspaceId: ChatWorkspaceId,
      conversationIds: readonly string[]
    ) =>
      conversationIds.length === 0
        ? Effect.succeed([])
        : traced("members")(() =>
            db
              .select({
                conversationId: chatConversationMember.conversationId,
                id: chatMember.externalId,
                isGuest: chatMember.isGuest,
                orgExternalId: chatMember.orgExternalId,
              })
              .from(chatConversationMember)
              .innerJoin(
                chatMember,
                and(
                  eq(
                    chatMember.workspaceId,
                    chatConversationMember.workspaceId
                  ),
                  eq(
                    chatMember.externalId,
                    chatConversationMember.memberExternalId
                  )
                )
              )
              .where(
                and(
                  eq(chatConversationMember.organizationId, organizationId),
                  eq(chatConversationMember.workspaceId, workspaceId),
                  inArray(chatConversationMember.conversationId, [
                    ...conversationIds,
                  ]),
                  eq(chatMember.isDeleted, false),
                  notInArray(chatMember.kind, [...NOT_PEOPLE])
                )
              )
              .orderBy(chatMember.externalId)
          );

    const rosters = (
      organizationId: string,
      workspaceId: ChatWorkspaceId,
      conversationIds: readonly ConversationId[]
    ) =>
      Effect.gen(function* () {
        const home = yield* homeOrg(organizationId, workspaceId);
        const rows = yield* places(
          organizationId,
          workspaceId,
          conversationIds
        );
        const roster = Map.groupBy(
          yield* members(
            organizationId,
            workspaceId,
            rows.map(({ conversationId }) => conversationId)
          ),
          ({ conversationId }) => conversationId
        );
        return yield* decodeSnapshot({
          homeOrg: home,
          places: rows.map((row) => [
            row.conversationId,
            {
              ...row,
              members: (roster.get(row.conversationId) ?? []).map(
                ({ id, isGuest, orgExternalId }) => ({
                  id,
                  isGuest,
                  orgExternalId,
                })
              ),
            },
          ]),
        }).pipe(Effect.orDie);
      }).pipe(
        Effect.withSpan("Rosters.rosters"),
        Effect.annotateLogs({ organizationId, workspaceId })
      );

    return Rosters.of({ rosters });
  })
);
