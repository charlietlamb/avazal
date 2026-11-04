import {
  chatConversation,
  chatConversationMember,
  chatMembership,
  chatThreadState,
} from "@avazal/db/schema";
import { ConversationId } from "@avazal/schema/chat-ids";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { Schema } from "effect";
import type { ChatChangeOf } from "../domain/changes";
import { type ApplyContext, accountsOf } from "./apply-context";
import { ChatConversations } from "./sealed-tables";

const toConversationId = Schema.decodeUnknownSync(ConversationId);

export const upsertConversation = async (
  context: ApplyContext,
  change: ChatChangeOf<"ConversationUpserted">
) => {
  const fields = change.conversation;
  const [columns] = await context.run(
    context.sealed.seal(ChatConversations, [
      {
        workspaceId: context.workspaceId,
        externalId: fields.externalId,
        kind: fields.kind,
        name: fields.name,
        topic: fields.topic,
        purpose: fields.purpose,
        properties: {
          postingRestricted: fields.postingRestricted,
          threadsRestricted: fields.threadsRestricted,
          tabs: fields.tabs,
          huddle: fields.huddle,
        },
        dmMemberExternalId: fields.dmMemberId,
        shared: fields.shared,
        isArchived: fields.archived,
        isReadOnly: fields.readOnly,
        ...(fields.createdBy === undefined
          ? {}
          : { createdBy: fields.createdBy }),
        ...(fields.createdAt === undefined
          ? {}
          : { remoteCreatedAt: fields.createdAt }),
        syncedAt: context.now,
      },
    ])
  );
  if (columns === undefined) {
    return;
  }
  const [row] = await context.tx
    .insert(chatConversation)
    .values({
      id: context.mintConversationId(),
      organizationId: context.organizationId,
      ...columns,
    })
    .onConflictDoUpdate({
      target: [chatConversation.workspaceId, chatConversation.externalId],
      set: columns,
    })
    .returning({ id: chatConversation.id });
  if (row === undefined) {
    return;
  }
  const conversationId = toConversationId(row.id);
  context.conversations.set(fields.externalId, conversationId);
  context.emit({ _tag: "conversation.changed", conversationId });
};

export const removeConversation = async (
  context: ApplyContext,
  change: ChatChangeOf<"ConversationRemoved">
) => {
  const conversationId = context.conversations.get(change.conversationId);
  if (conversationId === undefined) {
    return;
  }
  await context.tx
    .delete(chatConversation)
    .where(eq(chatConversation.id, conversationId));
  context.conversations.delete(change.conversationId);
  context.emit({ _tag: "conversation.removed", conversationId });
};

export const setConversationMembers = async (
  context: ApplyContext,
  change: ChatChangeOf<"ConversationMembersSet">
) => {
  const conversationId = context.conversations.get(change.conversationId);
  if (conversationId === undefined) {
    return;
  }
  await context.tx
    .delete(chatConversationMember)
    .where(eq(chatConversationMember.conversationId, conversationId));
  if (change.memberIds.length > 0) {
    await context.tx.insert(chatConversationMember).values(
      [...new Set(change.memberIds)].map((memberExternalId) => ({
        conversationId,
        memberExternalId,
        organizationId: context.organizationId,
        workspaceId: context.workspaceId,
      }))
    );
  }
  context.emit({ _tag: "conversation.changed", conversationId });
};

export const setConversationMember = async (
  context: ApplyContext,
  change: ChatChangeOf<"ConversationMemberSet">
) => {
  const conversationId = context.conversations.get(change.conversationId);
  if (conversationId === undefined) {
    return;
  }
  const changed = change.present
    ? await context.tx
        .insert(chatConversationMember)
        .values({
          conversationId,
          memberExternalId: change.memberId,
          organizationId: context.organizationId,
          workspaceId: context.workspaceId,
        })
        .onConflictDoNothing()
        .returning({ memberId: chatConversationMember.memberExternalId })
    : await context.tx
        .delete(chatConversationMember)
        .where(
          and(
            eq(chatConversationMember.conversationId, conversationId),
            eq(chatConversationMember.memberExternalId, change.memberId)
          )
        )
        .returning({ memberId: chatConversationMember.memberExternalId });
  if (changed.length > 0) {
    context.emit({ _tag: "conversation.changed", conversationId });
  }
};

const dropIfOrphaned = async (
  context: ApplyContext,
  conversationId: ConversationId
) => {
  const [active] = await context.tx
    .select({ accountId: chatMembership.accountId })
    .from(chatMembership)
    .where(
      and(
        eq(chatMembership.conversationId, conversationId),
        isNull(chatMembership.leftAt)
      )
    )
    .limit(1);
  if (active !== undefined) {
    return;
  }
  await context.tx
    .delete(chatConversation)
    .where(eq(chatConversation.id, conversationId));
  context.emit({ _tag: "conversation.removed", conversationId });
};

export const setMembership = async (
  context: ApplyContext,
  change: ChatChangeOf<"MembershipSet">
) => {
  const conversationId = context.conversations.get(change.conversationId);
  if (conversationId === undefined) {
    return;
  }
  const flags = {
    ...(change.muted === undefined ? {} : { muted: change.muted }),
    ...(change.closed === undefined ? {} : { closed: change.closed }),
  };
  for (const accountId of accountsOf(context, change.memberId)) {
    const leftAt = change.state === "left" ? change.at : null;
    await context.tx
      .insert(chatMembership)
      .values({
        accountId,
        conversationId,
        organizationId: context.organizationId,
        leftAt,
        ...flags,
      })
      .onConflictDoUpdate({
        target: [chatMembership.accountId, chatMembership.conversationId],
        set: {
          leftAt,
          ...flags,
          ...(change.state === "joined" ? { preview: false } : {}),
        },
      });
    context.emit({ _tag: "membership.changed", conversationId, accountId });
  }
  if (change.state === "left") {
    await dropIfOrphaned(context, conversationId);
  }
};

export const setReadCursor = async (
  context: ApplyContext,
  change: ChatChangeOf<"ReadCursorSet">
) => {
  const conversationId = context.conversations.get(change.conversationId);
  if (conversationId === undefined) {
    return;
  }
  for (const accountId of accountsOf(context, change.memberId)) {
    const forward = change.rewind
      ? undefined
      : or(
          isNull(chatMembership.lastReadAt),
          lt(chatMembership.lastReadAt, change.at)
        );
    const moved = await context.tx
      .update(chatMembership)
      .set({ lastReadMessageId: change.messageId, lastReadAt: change.at })
      .where(
        and(
          eq(chatMembership.accountId, accountId),
          eq(chatMembership.conversationId, conversationId),
          forward
        )
      )
      .returning({ accountId: chatMembership.accountId });
    if (moved.length > 0) {
      context.emit({ _tag: "read.changed", conversationId, accountId });
    }
  }
};

export const setThreadState = async (
  context: ApplyContext,
  change: ChatChangeOf<"ThreadStateSet">
) => {
  const conversationId = context.conversations.get(change.conversationId);
  if (conversationId === undefined) {
    return;
  }
  for (const accountId of accountsOf(context, change.memberId)) {
    await context.tx
      .insert(chatThreadState)
      .values({
        accountId,
        conversationId,
        rootMessageId: change.rootId,
        organizationId: context.organizationId,
        following: change.following,
        lastReadMessageId: change.lastReadMessageId,
        source: change.source,
      })
      .onConflictDoUpdate({
        target: [
          chatThreadState.accountId,
          chatThreadState.conversationId,
          chatThreadState.rootMessageId,
        ],
        set: {
          following: change.following,
          lastReadMessageId: sql`coalesce(excluded.last_read_message_id, ${chatThreadState.lastReadMessageId})`,
          source: change.source,
        },
      });
  }
  context.emit({
    _tag: "thread.changed",
    conversationId,
    rootId: change.rootId,
  });
};
