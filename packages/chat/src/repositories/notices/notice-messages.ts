import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import {
  chatConversation,
  chatMembership,
  chatMessage,
} from "@avazal/db/schema";
import type { Conversation } from "@avazal/schema/chat/chat";
import { toWorkspaceId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  mentionTargets,
  plainText,
} from "@avazal/schema/chat/messages/rich-text";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import { systemMembers } from "../../domain/members/member-refs";
import { messageKey } from "../../domain/messages/message-key";
import {
  type NoticeFacts,
  systemActivity,
} from "../../domain/notices/notice-rules";
import { importable } from "../db/importable";
import { keyed } from "../db/keyed";
import { conversationFromRow, messageColumns } from "../db/rows";
import type { Db } from "../db/tx";
import { mentionTargetsFor, type Viewer } from "../db/viewer";
import { hydrateMessages, loadMembers } from "../hydrate/hydrate";
import { titleGroups } from "../members/group-titles";
import { joinedMembership } from "../members/membership";
import { ChatConversations } from "../sealing/sealed-tables";
import { commentKind, commentThreads } from "./notice-comments";
import {
  authorIdOf,
  followedRoots,
  type MessageRef,
  mentionKinds,
  speakerName,
} from "./notice-lookups";

export interface NoticeMessage {
  readonly activity: string | null;
  readonly author: string;
  readonly conversation: Conversation;
  readonly facts: NoticeFacts;
  readonly message: ChatMessage;
  readonly place: string;
  readonly preview: string;
}

const DIRECT_KINDS = new Set(["dm", "group", "self"]);

const rowsFor = (db: Db, viewer: Viewer, refs: readonly MessageRef[]) =>
  db
    .select({
      message: messageColumns,
      conversation: chatConversation,
      muted: chatMembership.muted,
    })
    .from(chatMessage)
    .innerJoin(
      chatMembership,
      and(
        eq(chatMembership.conversationId, chatMessage.conversationId),
        eq(chatMembership.accountId, viewer.accountId),
        joinedMembership
      )
    )
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMessage.conversationId)
    )
    .where(
      and(
        importable,
        keyed(
          [chatMessage.conversationId, chatMessage.externalId],
          refs.map((ref) => [ref.conversationId, ref.messageId])
        )
      )
    );

export const loadNoticeMessages = (
  db: Db,
  sealed: typeof SealedTables.Service,
  viewer: Viewer,
  refs: readonly MessageRef[]
): Effect.Effect<readonly NoticeMessage[]> =>
  Effect.gen(function* () {
    if (refs.length === 0) {
      return [];
    }
    const [rows, targets] = yield* Effect.all(
      [
        Effect.promise(() => rowsFor(db, viewer, refs)),
        Effect.promise(() => mentionTargetsFor(db, viewer)),
      ],
      { concurrency: "unbounded" }
    );
    const messages = yield* hydrateMessages(
      db,
      sealed,
      viewer.accountId,
      rows.map((row) => row.message)
    );
    const [mentioned, followed, comments, opened] = yield* Effect.all(
      [
        Effect.promise(() => mentionKinds(db, refs, targets)),
        Effect.promise(() => followedRoots(db, viewer, messages)),
        commentThreads(db, sealed, messages),
        sealed.open(
          ChatConversations,
          rows.map((row) => row.conversation)
        ),
      ],
      { concurrency: "unbounded" }
    );
    const conversations = yield* titleGroups(
      db,
      sealed,
      viewer.memberId,
      opened.map(conversationFromRow)
    );
    const members = yield* loadMembers(
      db,
      sealed,
      toWorkspaceId(viewer.workspace.id),
      [
        ...messages.flatMap((message) => authorIdOf(message) ?? []),
        ...messages.flatMap((message) => mentionTargets(message.content)),
        ...messages.flatMap((message) => systemMembers(message.system)),
        ...conversations.flatMap(
          (conversation) => conversation.dmMemberId ?? []
        ),
      ]
    );
    const names = new Map<string, string>(
      members.map((member) => [member.externalId, member.name])
    );
    const nameOf = (memberId: string) => names.get(memberId);
    const byId = new Map(
      conversations.map((conversation) => [conversation.id, conversation])
    );
    const mutedIn = new Map(
      rows.map((row) => [row.conversation.id, row.muted])
    );
    return messages.flatMap((message): NoticeMessage[] => {
      const conversation = byId.get(message.conversationId);
      if (conversation === undefined) {
        return [];
      }
      const key = messageKey(message.conversationId, message.id);
      const authorId = authorIdOf(message);
      const direct = DIRECT_KINDS.has(conversation.kind);
      const title =
        conversation.dmMemberId === null
          ? (conversation.name ?? "Conversation")
          : (names.get(conversation.dmMemberId) ?? "Someone");
      const author = speakerName(message, names);
      const reply =
        message.thread !== null && message.thread.rootId !== message.id;
      return [
        {
          activity: systemActivity(message.system, nameOf),
          author,
          conversation,
          message,
          place: direct ? title : `#${title}`,
          preview: plainText(message.content, nameOf),
          facts: {
            authorId,
            comment: commentKind(message, comments),
            conversationId: conversation.externalId,
            deleted: message.deletedAt !== null,
            direct,
            groupDm: conversation.kind === "group",
            edited: message.editedAt !== null,
            mention: mentioned.get(key) ?? null,
            followedReply:
              reply &&
              followed.has(
                messageKey(
                  message.conversationId,
                  message.thread?.rootId ?? message.id
                )
              ),
            muted: mutedIn.get(message.conversationId) ?? false,
            reply,
            text: plainText(message.content),
          },
        },
      ];
    });
  });
