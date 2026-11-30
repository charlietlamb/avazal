import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { chatAccount, chatConversation } from "@avazal/db/schema";
import type { ChatFeedEvent } from "@avazal/schema/chat/chat";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  type ConversationId,
  ExternalId,
  toAccountId,
  toConversationId,
} from "@avazal/schema/chat/ids";
import { and, eq, inArray } from "drizzle-orm";
import type { Effect } from "effect";
import { type ChatChange, conversationRefs } from "../../domain/changes";
import type { Tx } from "../db/tx";
import type { StoredRows } from "./stored-rows";

export interface ApplyAccount {
  readonly id: ChatAccountId;
  readonly memberId: ExternalId;
}

export interface ApplyContext {
  readonly accountsByMember: ReadonlyMap<string, readonly ChatAccountId[]>;
  readonly conversations: Map<string, ConversationId>;
  readonly emit: (event: ChatFeedEvent) => void;
  readonly freshMessages: Set<string>;
  readonly now: Date;
  readonly organizationId: string;
  readonly run: <A>(effect: Effect.Effect<A>) => Promise<A>;
  readonly sealed: typeof SealedTables.Service;
  readonly stored: StoredRows;
  readonly tx: Tx;
  readonly workspaceId: ChatWorkspaceId;
}

export const loadConversations = async (
  tx: Tx,
  workspaceId: ChatWorkspaceId,
  changes: readonly ChatChange[],
  known: ReadonlyMap<string, ConversationId> = new Map()
) => {
  const conversations = new Map(known);
  const externalIds = [...new Set(changes.flatMap(conversationRefs))].filter(
    (externalId) => !conversations.has(externalId)
  );
  if (externalIds.length === 0) {
    return conversations;
  }
  const rows = await tx
    .select({
      id: chatConversation.id,
      externalId: chatConversation.externalId,
    })
    .from(chatConversation)
    .where(
      and(
        eq(chatConversation.workspaceId, workspaceId),
        inArray(chatConversation.externalId, externalIds)
      )
    );
  for (const row of rows) {
    conversations.set(row.externalId, toConversationId(row.id));
  }
  return conversations;
};

export const loadAccounts = async (
  tx: Tx,
  workspaceId: ChatWorkspaceId
): Promise<readonly ApplyAccount[]> => {
  const rows = await tx
    .select({
      id: chatAccount.id,
      memberId: chatAccount.memberExternalId,
    })
    .from(chatAccount)
    .where(
      and(
        eq(chatAccount.workspaceId, workspaceId),
        eq(chatAccount.status, "active")
      )
    );
  return rows.map((row) => ({
    id: toAccountId(row.id),
    memberId: ExternalId.make(row.memberId),
  }));
};

export const accountsByMember = (accounts: readonly ApplyAccount[]) =>
  new Map<string, readonly ChatAccountId[]>(
    Array.from(
      Map.groupBy(accounts, (account) => account.memberId),
      ([memberId, group]) => [memberId, group.map((account) => account.id)]
    )
  );

export const accountsOf = (context: ApplyContext, memberId: ExternalId) =>
  context.accountsByMember.get(memberId) ?? [];
