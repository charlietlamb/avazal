import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { Session } from "@avazal/schema/principal";
import { Effect } from "effect";
import { messageKey } from "../../domain/messages/message-key";
import type { MessageRow } from "../db/rows";
import { type ConversationViewer, viewersOf } from "../db/viewer";
import {
  hydrateMessages,
  loadMembers,
  type MemberLoader,
} from "../hydrate/hydrate";

export const requestedSpan = (name: string, requested: number) =>
  Effect.withSpan(`ChatReads.${name}`, { attributes: { requested } });

export const batchHydration = (
  db: typeof Database.Service,
  sealed: typeof SealedTables.Service
) => {
  const directMembers: MemberLoader = (workspaceId, memberIds) =>
    loadMembers(db, sealed, workspaceId, memberIds);

  const viewersIn = (
    session: Session,
    workspaceId: ChatWorkspaceId,
    conversationIds: readonly ConversationId[]
  ) =>
    Effect.map(
      Effect.promise(() => viewersOf(db, session, conversationIds)),
      (viewers) =>
        new Map(
          [...viewers].filter(
            ([, viewer]) => viewer.conversation.workspaceId === workspaceId
          )
        )
    );

  const hydrateByKey = (
    viewer: ConversationViewer | undefined,
    rows: readonly MessageRow[]
  ) =>
    Effect.map(
      viewer === undefined
        ? Effect.succeed([])
        : hydrateMessages(db, sealed, viewer.accountId, rows),
      (hydrated) =>
        new Map(
          hydrated.map((message) => [
            messageKey(message.conversationId, message.id),
            message,
          ])
        )
    );

  const hydratedIn = (
    hydrated: ReadonlyMap<string, ChatMessage>,
    rows: readonly MessageRow[]
  ) =>
    rows.flatMap(
      (row) =>
        hydrated.get(messageKey(row.conversationId, row.externalId)) ?? []
    );

  return { directMembers, viewersIn, hydrateByKey, hydratedIn };
};
