import type { ChatChange } from "@avazal/chat/changes";
import {
  id,
  mention,
  paragraph,
  plain,
  t,
  tsOf,
} from "@avazal/chat-fixtures/chat-board-builders";
import type { ExternalId } from "@avazal/schema/chat-ids";

export const BULK_CONVERSATIONS = 50;
const BULK_MESSAGES = 2000;
const LOAD_MESSAGES = 10_000;
const SPACING_MS = 45_000;
const AUTHORS = ["U0MAYA", "U0DANIEL", "U0PRIYA", "U0SARAH", "U0TOM"].map(id);

const authorAt = (index: number) =>
  AUTHORS[index % AUTHORS.length] ?? id("U0MAYA");

const bulkMessage = (
  conversationId: ExternalId,
  me: ExternalId,
  index: number,
  sentAt: Date,
  rootAt: Date | null
): ChatChange => ({
  _tag: "MessageUpserted",
  conversationId,
  message: {
    id: tsOf(sentAt),
    sentAt,
    author: { _tag: "Member", memberId: authorAt(index) },
    kind: "message",
    system: null,
    content:
      index % 50 === 0
        ? paragraph(mention(me), t(` bulk message ${index} needs a look`))
        : plain(`Bulk message ${index} about the Harbor export and pricing`),
    attachments: [],
    thread:
      rootAt === null
        ? null
        : {
            rootId: tsOf(rootAt),
            replyCount: 0,
            replyMemberIds: [],
            latestReplyAt: null,
            broadcast: false,
            locked: false,
          },
    editedAt: null,
    restricted: null,
    fileIds: [],
  },
});

interface FixtureConversation {
  readonly count: number;
  readonly me: ExternalId;
  readonly members: readonly ExternalId[];
  readonly name: string;
  readonly now: Date;
  readonly number: number;
}

const fixtureConversation = ({
  count,
  me,
  members,
  name,
  now,
  number,
}: FixtureConversation): readonly ChatChange[] => {
  const conversationId = id(`C0BULK${String(number).padStart(3, "0")}`);
  const start = now.getTime() - count * SPACING_MS - number * 1000;
  const messages = Array.from({ length: count }, (_, index) => {
    const sentAt = new Date(start + index * SPACING_MS);
    const rootIndex = index - (index % 100);
    const inThread = index % 100 > 0 && index % 100 <= 3;
    return bulkMessage(
      conversationId,
      me,
      index,
      sentAt,
      inThread ? new Date(start + rootIndex * SPACING_MS) : null
    );
  });
  const lastRead = messages[count - 20];
  return [
    {
      _tag: "ConversationUpserted",
      conversation: {
        externalId: conversationId,
        kind: "channel",
        name,
        topic: null,
        purpose: "Query timing fixture",
        dmMemberId: null,
        shared: "none",
        archived: false,
        readOnly: false,
        postingRestricted: false,
        threadsRestricted: false,
        tabs: [],
        huddle: null,
      },
    },
    { _tag: "ConversationMembersSet", conversationId, memberIds: members },
    {
      _tag: "MembershipSet",
      conversationId,
      memberId: me,
      state: "joined",
      at: new Date(start),
    },
    ...messages,
    ...(lastRead?._tag === "MessageUpserted"
      ? [
          {
            _tag: "ReadCursorSet" as const,
            conversationId,
            memberId: me,
            messageId: lastRead.message.id,
            at: lastRead.message.sentAt,
            rewind: true,
          },
        ]
      : []),
  ];
};

export const bulkConversation = (
  me: ExternalId,
  members: readonly ExternalId[],
  number: number,
  now: Date
) =>
  fixtureConversation({
    count: BULK_MESSAGES,
    me,
    members,
    name: `bulk-${number}`,
    now,
    number,
  });

export const loadConversation = (
  me: ExternalId,
  members: readonly ExternalId[],
  now: Date
) =>
  fixtureConversation({
    count: LOAD_MESSAGES,
    me,
    members,
    name: "load-10k",
    now,
    number: 0,
  });
