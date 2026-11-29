import type { ChatChange } from "@avazal/chat/domain/changes";
import type {
  BoardConversation,
  BoardMessage,
  ChatBoard,
} from "@avazal/fixtures/chat-board-builders";
import type { ExternalId } from "@avazal/schema/chat/ids";

const DAY = 86_400_000;

const joinedAt = (conversation: BoardConversation) =>
  new Date(
    (conversation.messages[0]?.sentAt.getTime() ?? Date.UTC(2026, 0, 1)) - DAY
  );

export const messageChange = (
  conversationId: ExternalId,
  message: BoardMessage
): ChatChange => ({
  _tag: "MessageUpserted",
  conversationId,
  message: {
    id: message.id,
    sentAt: message.sentAt,
    author: message.author,
    kind: message.kind,
    system: message.system,
    content: message.content,
    attachments: message.attachments,
    thread: message.thread,
    editedAt: message.editedAt,
    restricted: message.restricted,
    fileIds: message.files.map((file) => file.id),
    pinned: message.pinned,
  },
});

const conversationChanges = (
  board: ChatBoard,
  conversation: BoardConversation
): readonly ChatChange[] => [
  { _tag: "ConversationUpserted", conversation: conversation.fields },
  {
    _tag: "ConversationMembersSet",
    conversationId: conversation.fields.externalId,
    memberIds: conversation.memberIds,
  },
  {
    _tag: "MembershipSet",
    conversationId: conversation.fields.externalId,
    memberId: board.me,
    state: "joined",
    muted: conversation.muted,
    closed: false,
    at: joinedAt(conversation),
  },
];

const messageChanges = (conversation: BoardConversation) =>
  conversation.messages.flatMap((message): readonly ChatChange[] => [
    ...message.files.map(
      (file): ChatChange => ({
        _tag: "FileUpserted",
        file,
        source: { url: null, thumbUrl: null },
      })
    ),
    messageChange(conversation.fields.externalId, message),
  ]);

const stateChanges = (
  board: ChatBoard,
  conversation: BoardConversation
): readonly ChatChange[] => {
  const externalId = conversation.fields.externalId;
  const lastRead = conversation.messages.find(
    (message) => message.id === conversation.lastReadId
  );
  return [
    ...conversation.messages
      .filter((message) => message.reactions.length > 0)
      .map(
        (message): ChatChange => ({
          _tag: "ReactionsReplaced",
          conversationId: externalId,
          messageId: message.id,
          reactions: message.reactions,
        })
      ),
    ...(lastRead === undefined
      ? []
      : [
          {
            _tag: "ReadCursorSet" as const,
            conversationId: externalId,
            memberId: board.me,
            messageId: lastRead.id,
            at: lastRead.sentAt,
            rewind: true,
          },
        ]),
    ...conversation.following.map(
      (rootId): ChatChange => ({
        _tag: "ThreadStateSet",
        conversationId: externalId,
        rootId,
        memberId: board.me,
        following: true,
        lastRead: null,
        rewind: false,
        source: "provider",
      })
    ),
  ];
};

export const boardChanges = (
  board: ChatBoard,
  now: Date
): readonly ChatChange[] => [
  ...board.orgs.map((org): ChatChange => ({ _tag: "OrgUpserted", org })),
  ...board.members.map(
    (member): ChatChange => ({ _tag: "MemberUpserted", member })
  ),
  { _tag: "EmojiChanged", added: board.emoji, removed: [] },
  { _tag: "UsergroupsSet", usergroups: board.usergroups },
  ...board.conversations.flatMap((conversation) =>
    conversationChanges(board, conversation)
  ),
  ...board.conversations.flatMap(messageChanges),
  ...board.conversations.flatMap((conversation) =>
    stateChanges(board, conversation)
  ),
  ...board.presence.map(
    (presence): ChatChange => ({
      _tag: "PresenceSeen",
      memberId: presence.memberId,
      state: presence.state,
      at: now,
    })
  ),
];
