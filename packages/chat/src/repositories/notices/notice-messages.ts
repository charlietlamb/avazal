import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import {
  chatConversation,
  chatMembership,
  chatMessage,
} from "@avazal/db/schema";
import type { Conversation } from "@avazal/schema/chat/chat";
import { toWorkspaceId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import { messageKey } from "../../domain/messages/message-key";
import type { NoticeFacts } from "../../domain/notices/notice-rules";
import { keyed } from "../db/keyed";
import { conversationFromRow } from "../db/rows";
import type { Db } from "../db/tx";
import { mentionTargetsFor, type Viewer } from "../db/viewer";
import { hydrateMessages, loadMembers } from "../hydrate/hydrate";
import { titleGroups } from "../members/group-titles";
import { heldBy } from "../members/membership";
import { ChatConversations } from "../sealing/sealed-tables";
import {
  authorIdOf,
  followedRoots,
  type MessageRef,
  mentionedKeys,
  speakerName,
} from "./notice-lookups";

export interface NoticeMessage {
  readonly author: string;
  readonly conversation: Conversation;
  readonly facts: NoticeFacts;
  readonly message: ChatMessage;
  readonly place: string;
}

const DIRECT_KINDS = new Set(["dm", "group", "self"]);

const rowsFor = (db: Db, viewer: Viewer, refs: readonly MessageRef[]) =>
  db
    .select({
      message: chatMessage,
      conversation: chatConversation,
      muted: chatMembership.muted,
    })
    .from(chatMessage)
    .innerJoin(
      chatMembership,
      and(
        eq(chatMembership.conversationId, chatMessage.conversationId),
        heldBy(viewer.accountId)
      )
    )
    .innerJoin(
      chatConversation,
      eq(chatConversation.id, chatMessage.conversationId)
    )
    .where(
      keyed(
        [chatMessage.conversationId, chatMessage.externalId],
        refs.map((ref) => [ref.conversationId, ref.messageId])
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
    const [mentioned, followed, opened] = yield* Effect.all(
      [
        Effect.promise(() => mentionedKeys(db, refs, targets)),
        Effect.promise(() => followedRoots(db, viewer, messages)),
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
        ...conversations.flatMap(
          (conversation) => conversation.dmMemberId ?? []
        ),
      ]
    );
    const names = new Map(
      members.map((member) => [member.externalId, member.name])
    );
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
      return [
        {
          author,
          conversation,
          message,
          place: direct ? title : `#${title}`,
          facts: {
            authorId,
            deleted: message.deletedAt !== null,
            direct,
            mentioned: mentioned.has(key),
            followedReply:
              message.thread !== null &&
              message.thread.rootId !== message.id &&
              followed.has(
                messageKey(message.conversationId, message.thread.rootId)
              ),
            muted: mutedIn.get(message.conversationId) ?? false,
            text: plainText(message.content),
          },
        },
      ];
    });
  });
