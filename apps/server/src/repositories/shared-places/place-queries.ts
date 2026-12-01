import {
  ChatConversations,
  ChatFiles,
  ChatMembers,
  ChatWorkspaces,
} from "@avazal/chat/repositories/sealing/sealed-tables";
import {
  chatConversation,
  chatConversationMember,
  chatFile,
  chatMember,
  chatMessage,
  chatMessageFile,
  chatWorkspace,
} from "@avazal/db/schema";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { Effect } from "effect";
import { type PlaceStore, traced, uniqueOf, unlessEmpty } from "./place-store";
import type { SharedFileMode } from "./place-types";

export const makePlaceQueries = ({ db, sealed }: PlaceStore) => {
  const filesOf = (fileId: ExternalId, mode: SharedFileMode) =>
    traced("files")(() =>
      db
        .select({
          workspaceId: chatFile.workspaceId,
          externalId: chatFile.externalId,
          organizationId: chatFile.organizationId,
          name: chatFile.name,
          title: chatFile.title,
        })
        .from(chatFile)
        .where(
          and(
            eq(chatFile.externalId, fileId),
            eq(chatFile.mode, mode),
            isNull(chatFile.deletedAt)
          )
        )
    ).pipe(Effect.flatMap((rows) => sealed.open(ChatFiles, rows)));

  const workspacesOf = (ids: readonly string[]) =>
    traced("workspaces")(() =>
      db
        .select({
          id: chatWorkspace.id,
          externalId: chatWorkspace.externalId,
          name: chatWorkspace.name,
        })
        .from(chatWorkspace)
        .where(inArray(chatWorkspace.id, [...ids]))
    ).pipe(Effect.flatMap((rows) => sealed.open(ChatWorkspaces, rows)));

  const conversationsIn = (workspaceIds: readonly string[]) =>
    traced("conversations")(() =>
      db
        .select({
          id: chatConversation.id,
          workspaceId: chatConversation.workspaceId,
          externalId: chatConversation.externalId,
          kind: chatConversation.kind,
          name: chatConversation.name,
          properties: chatConversation.properties,
        })
        .from(chatConversation)
        .where(
          and(
            inArray(chatConversation.workspaceId, [...workspaceIds]),
            eq(chatConversation.isArchived, false)
          )
        )
    ).pipe(Effect.flatMap((rows) => sealed.open(ChatConversations, rows)));

  const sharesOf = (fileId: ExternalId, workspaceIds: readonly string[]) =>
    traced("shares")(() =>
      db
        .select({
          conversationId: chatMessageFile.conversationId,
          workspaceId: chatMessageFile.workspaceId,
          authorExternalId: chatMessage.authorExternalId,
        })
        .from(chatMessageFile)
        .innerJoin(
          chatMessage,
          and(
            eq(chatMessage.conversationId, chatMessageFile.conversationId),
            eq(chatMessage.externalId, chatMessageFile.messageId)
          )
        )
        .where(
          and(
            eq(chatMessageFile.fileExternalId, fileId),
            inArray(chatMessageFile.workspaceId, [...workspaceIds])
          )
        )
        .orderBy(desc(chatMessageFile.messageId))
    );

  const rostersOf = (conversationIds: readonly string[]) =>
    unlessEmpty(conversationIds, () =>
      traced("rosters")(() =>
        db
          .select({
            conversationId: chatConversationMember.conversationId,
            memberExternalId: chatConversationMember.memberExternalId,
          })
          .from(chatConversationMember)
          .where(
            inArray(chatConversationMember.conversationId, [...conversationIds])
          )
      )
    );

  const namesOf = (pairs: readonly { workspaceId: string; id: string }[]) =>
    unlessEmpty(pairs, () =>
      traced("names")(() =>
        db
          .select({
            workspaceId: chatMember.workspaceId,
            externalId: chatMember.externalId,
            name: chatMember.name,
            displayName: chatMember.displayName,
          })
          .from(chatMember)
          .where(
            and(
              inArray(chatMember.workspaceId, [
                ...uniqueOf(pairs.map((pair) => pair.workspaceId)),
              ]),
              inArray(chatMember.externalId, [
                ...uniqueOf(pairs.map((pair) => pair.id)),
              ])
            )
          )
      ).pipe(Effect.flatMap((rows) => sealed.open(ChatMembers, rows)))
    );

  return {
    conversationsIn,
    filesOf,
    namesOf,
    rostersOf,
    sharesOf,
    workspacesOf,
  };
};
