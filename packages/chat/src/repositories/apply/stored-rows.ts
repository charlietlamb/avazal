import { chatConversation, chatMembership } from "@avazal/db/schema";
import type { ChatAccountId, ConversationId } from "@avazal/schema/chat/ids";
import { inArray, sql } from "drizzle-orm";
import type { ChatChange } from "../../domain/changes";
import type { OpenedConversation } from "../db/rows";
import { ChatConversations } from "../sealing/sealed-tables";
import type { ApplyContext } from "./apply-context";

export interface StoredMembership {
  readonly closed: boolean;
  readonly leftAt: Date | null;
  readonly muted: boolean;
  readonly preview: boolean;
}

export interface StoredRows {
  readonly conversations: Map<string, OpenedConversation>;
  readonly memberships: Map<string, StoredMembership>;
}

const PREFETCHABLE = new Set<ChatChange["_tag"]>([
  "ConversationUpserted",
  "MembershipSet",
  "ReadCursorSet",
]);

export const membershipKey = (accountId: string, conversationId: string) =>
  `${accountId}:${conversationId}`;

export const takeStored = <A>(stored: Map<string, A>, key: string) => {
  const value = stored.get(key);
  stored.delete(key);
  return value;
};

const storedConversations = async (
  context: Omit<ApplyContext, "stored">,
  ids: readonly ConversationId[]
) => {
  if (ids.length === 0) {
    return new Map<string, OpenedConversation>();
  }
  const rows = await context.tx
    .select()
    .from(chatConversation)
    .where(inArray(chatConversation.id, [...ids]));
  const opened = await context.run(
    context.sealed.open(ChatConversations, rows)
  );
  return new Map<string, OpenedConversation>(
    opened.map((row) => [row.id, row])
  );
};

const storedMemberships = async (
  context: Omit<ApplyContext, "stored">,
  pairs: readonly (readonly [ChatAccountId, ConversationId])[]
) => {
  if (pairs.length === 0) {
    return new Map<string, StoredMembership>();
  }
  const rows = await context.tx
    .select({
      accountId: chatMembership.accountId,
      conversationId: chatMembership.conversationId,
      closed: chatMembership.closed,
      leftAt: chatMembership.leftAt,
      muted: chatMembership.muted,
      preview: chatMembership.preview,
    })
    .from(chatMembership)
    .where(
      sql`(${chatMembership.accountId}, ${chatMembership.conversationId}) in (select * from unnest(${sql.param(pairs.map(([accountId]) => accountId))}::text[], ${sql.param(pairs.map(([, conversationId]) => conversationId))}::text[]))`
    )
    .for("update");
  return new Map(
    rows.map(({ accountId, conversationId, ...membership }) => [
      membershipKey(accountId, conversationId),
      membership,
    ])
  );
};

export const loadStoredRows = async (
  context: Omit<ApplyContext, "stored">,
  changes: readonly ChatChange[]
): Promise<StoredRows> => {
  if (!changes.every((change) => PREFETCHABLE.has(change._tag))) {
    return { conversations: new Map(), memberships: new Map() };
  }
  const known = (externalId: string) => {
    const conversationId = context.conversations.get(externalId);
    return conversationId === undefined ? [] : [conversationId];
  };
  const conversationIds = changes.flatMap((change) =>
    change._tag === "ConversationUpserted"
      ? known(change.conversation.externalId)
      : []
  );
  const pairs = changes.flatMap((change) =>
    change._tag === "MembershipSet" && change.state === "joined"
      ? known(change.conversationId).flatMap((conversationId) =>
          (context.accountsByMember.get(change.memberId) ?? []).map(
            (accountId) => [accountId, conversationId] as const
          )
        )
      : []
  );
  return {
    conversations: await storedConversations(context, [
      ...new Set(conversationIds),
    ]),
    memberships: await storedMemberships(context, pairs),
  };
};
