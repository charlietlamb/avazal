import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { chatConversation, chatMember, chatMessage } from "@avazal/db/schema";
import type { Member } from "@avazal/schema/chat/chat";
import {
  type ChatAccountId,
  type ChatWorkspaceId,
  toConversationId,
} from "@avazal/schema/chat/ids";
import type {
  Attachment,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { mentionTargets } from "@avazal/schema/chat/messages/rich-text";
import { and, eq, inArray } from "drizzle-orm";
import { Effect, Ref } from "effect";
import { systemMembers } from "../../domain/members/member-refs";
import { messageKey } from "../../domain/messages/message-key";
import { keyed } from "../db/keyed";
import {
  type MessageRow,
  memberColumns,
  memberFromRow,
  messageFieldsFromRow,
  type OpenedMessage,
} from "../db/rows";
import type { Db } from "../db/tx";
import { ChatMembers, ChatMessages } from "../sealing/sealed-tables";
import {
  broadcastRootOf,
  loadFiles,
  loadFollowing,
  loadReactions,
  loadReplyApps,
  loadRootPreviews,
} from "./hydrate-loaders";

const shareKeyOf = (
  workspaceId: string,
  conversationExternalId: string,
  messageId: string
) => `${workspaceId}\u0000${conversationExternalId}\u0000${messageId}`;

const loadShareReplyCounts = async (
  db: Db,
  opened: readonly OpenedMessage[]
) => {
  const shares = opened.flatMap((row) =>
    row.attachments.flatMap((attachment) =>
      attachment._tag === "MessageShare"
        ? [{ workspaceId: row.workspaceId, ...attachment }]
        : []
    )
  );
  if (shares.length === 0) {
    return new Map<string, number>();
  }
  const found = await db
    .select({
      workspaceId: chatConversation.workspaceId,
      conversationExternalId: chatConversation.externalId,
      messageId: chatMessage.externalId,
      replyCount: chatMessage.replyCount,
    })
    .from(chatMessage)
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMessage.conversationId)
    )
    .where(
      keyed(
        [
          chatConversation.workspaceId,
          chatConversation.externalId,
          chatMessage.externalId,
        ],
        shares.map((share) => [
          share.workspaceId,
          share.conversationExternalId,
          share.messageId,
        ])
      )
    );
  return new Map(
    found.map((row) => [
      shareKeyOf(row.workspaceId, row.conversationExternalId, row.messageId),
      row.replyCount,
    ])
  );
};

const withShareReplyCounts = (
  workspaceId: string,
  attachments: readonly Attachment[],
  replyCounts: ReadonlyMap<string, number>
) =>
  attachments.map((attachment) =>
    attachment._tag === "MessageShare" && attachment.preview !== null
      ? {
          ...attachment,
          preview: {
            ...attachment.preview,
            replyCount:
              replyCounts.get(
                shareKeyOf(
                  workspaceId,
                  attachment.conversationExternalId,
                  attachment.messageId
                )
              ) ?? null,
          },
        }
      : attachment
  );

const openWithShareReplyCounts = (
  db: Db,
  sealed: typeof SealedTables.Service,
  rows: readonly MessageRow[]
) =>
  Effect.gen(function* () {
    const opened = yield* sealed.open(ChatMessages, rows);
    return {
      opened,
      replyCounts: yield* Effect.promise(() =>
        loadShareReplyCounts(db, opened)
      ),
    };
  });

export const hydrateMessages = (
  db: Db,
  sealed: typeof SealedTables.Service,
  accountId: ChatAccountId,
  rows: readonly MessageRow[]
): Effect.Effect<readonly ChatMessage[]> =>
  Effect.gen(function* () {
    if (rows.length === 0) {
      return [];
    }
    const [
      { opened, replyCounts },
      reactions,
      files,
      following,
      rootPreviews,
      replyApps,
    ] = yield* Effect.all(
      [
        openWithShareReplyCounts(db, sealed, rows),
        Effect.promise(() => loadReactions(db, rows)),
        loadFiles(db, sealed, rows),
        Effect.promise(() => loadFollowing(db, accountId, rows)),
        loadRootPreviews(db, sealed, rows),
        loadReplyApps(db, sealed, rows),
      ],
      { concurrency: "unbounded" }
    );
    return opened.map((row): ChatMessage => {
      const fields = messageFieldsFromRow(row);
      const key = messageKey(row.conversationId, row.externalId);
      const broadcastRoot = broadcastRootOf(row);
      return {
        conversationId: toConversationId(row.conversationId),
        ...fields,
        attachments: withShareReplyCounts(
          row.workspaceId,
          fields.attachments,
          replyCounts
        ),
        thread:
          fields.thread === null
            ? null
            : {
                ...fields.thread,
                following: following.has(
                  messageKey(row.conversationId, fields.thread.rootId)
                ),
                rootPreview:
                  broadcastRoot === null
                    ? null
                    : (rootPreviews.get(
                        messageKey(row.conversationId, broadcastRoot)
                      ) ?? null),
                replyApps: replyApps.get(key) ?? [],
              },
        files: files.get(key) ?? [],
        reactions: reactions.get(key) ?? [],
        pinned: row.isPinned,
        deletedAt: row.deletedAt,
      };
    });
  });

export const referencedMembers = (message: ChatMessage): readonly string[] => [
  ...(message.author._tag === "Member" ? [message.author.memberId] : []),
  ...(message.author._tag === "App" && message.author.memberId !== null
    ? [message.author.memberId]
    : []),
  ...mentionTargets(message.content),
  ...message.reactions.flatMap((reaction) => reaction.memberIds),
  ...(message.thread?.replyMemberIds ?? []),
  ...systemMembers(message.system),
];

export const loadMembers = (
  db: Db,
  sealed: typeof SealedTables.Service,
  workspaceId: ChatWorkspaceId,
  memberIds: Iterable<string>
): Effect.Effect<readonly Member[]> =>
  Effect.gen(function* () {
    const ids = [...new Set(memberIds)];
    if (ids.length === 0) {
      return [];
    }
    const rows = yield* Effect.promise(() =>
      db
        .select(memberColumns)
        .from(chatMember)
        .where(
          and(
            eq(chatMember.workspaceId, workspaceId),
            inArray(chatMember.externalId, ids)
          )
        )
    );
    const byId = new Map(
      (yield* sealed.open(ChatMembers, rows)).map((row) => [
        row.externalId,
        memberFromRow(row),
      ])
    );
    return ids.flatMap((id) => byId.get(id) ?? []);
  });

export type MemberLoader = (
  workspaceId: ChatWorkspaceId,
  memberIds: Iterable<string>
) => Effect.Effect<readonly Member[]>;

export const sharedMemberLoader = (
  db: Db,
  sealed: typeof SealedTables.Service
): Effect.Effect<MemberLoader> =>
  Effect.map(
    Ref.make<ReadonlyMap<string, Member | null>>(new Map()),
    (known) => (workspaceId, memberIds) =>
      Effect.gen(function* () {
        const keyOf = (id: string) => `${workspaceId}:${id}`;
        const ids = [...new Set(memberIds)];
        const seen = yield* Ref.get(known);
        const missing = ids.filter((id) => !seen.has(keyOf(id)));
        const loaded = new Map(
          (yield* loadMembers(db, sealed, workspaceId, missing)).map(
            (member) => [member.externalId as string, member]
          )
        );
        const all = yield* Ref.updateAndGet(
          known,
          (current) =>
            new Map([
              ...current,
              ...missing.map(
                (id) => [keyOf(id), loaded.get(id) ?? null] as const
              ),
            ])
        );
        return ids.flatMap((id) => all.get(keyOf(id)) ?? []);
      })
  );

export const memberIdsOf = (
  messages: readonly ChatMessage[],
  extra: readonly string[] = []
) => [...messages.flatMap(referencedMembers), ...extra];

export const membersOf = (
  db: Db,
  sealed: typeof SealedTables.Service,
  workspaceId: ChatWorkspaceId,
  messages: readonly ChatMessage[],
  extra: readonly string[] = []
) => loadMembers(db, sealed, workspaceId, memberIdsOf(messages, extra));
