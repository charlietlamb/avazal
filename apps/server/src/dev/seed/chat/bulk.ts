import type { ChatChange } from "@avazal/chat/domain/changes";
import {
  id,
  mention,
  paragraph,
  plain,
  t,
  tsOf,
} from "@avazal/fixtures/chat-board-builders";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { Attachment } from "@avazal/schema/chat/messages/message";

export const BULK_CONVERSATIONS = 50;
const BULK_MESSAGES = 2000;
const LOAD_MESSAGES = 10_000;
const SCROLL_MESSAGES = 1200;
const SCROLL_GROUP = 3;
const LONG_THREAD_OFFSET = 200;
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
    const replies = rootIndex === count - LONG_THREAD_OFFSET ? 60 : 3;
    const inThread = index % 100 > 0 && index % 100 <= replies;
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

const SCROLL_LONG =
  "Rolling the Harbor export to the remaining orgs today. The replica lag alert fired twice overnight, both times during the nightly invoice batch, so I paused the backfill, raised the consumer count and reran the failed partitions. Nothing was lost, but the dashboard still shows the gap until the next compaction.";

const scrollAttachments = (index: number): readonly Attachment[] => {
  if (index % 7 === 3) {
    return [
      {
        _tag: "Unfurl",
        url: `https://example.com/harbor/${index}`,
        title: `Harbor export rollout notes ${index}`,
        text: "Owners, dates and the metrics we agreed on the kickoff call.",
        imageUrl: "/dev/video/landscape-thumb.jpg",
        imageSize: { width: 1280, height: 720 },
        service: "Notion",
        serviceIconUrl: null,
      },
    ];
  }
  if (index % 7 === 5) {
    return [
      {
        _tag: "Unfurl",
        url: `https://example.com/pricing/${index}`,
        title: `Pricing review ${index}`,
        text: "Usage limits, credit systems and subscription logic for the new plans.",
        imageUrl: null,
        imageSize: null,
        service: "Linear",
        serviceIconUrl: null,
      },
    ];
  }
  return [];
};

const scrollContent = (index: number) => {
  if (index % 5 === 2) {
    return plain(SCROLL_LONG);
  }
  if (index % 11 === 6) {
    return {
      blocks: [
        {
          _tag: "Code" as const,
          inlines: [
            t(
              `select org_id, count(*)\nfrom entities\nwhere customer_id = $${index}\ngroup by 1\norder by 2 desc\nlimit 20;`
            ),
          ],
        },
      ],
    };
  }
  return plain(`Scroll message ${index} about the Harbor export`);
};

export const scrollConversation = (
  members: readonly ExternalId[],
  now: Date
): readonly ChatChange[] => {
  const conversationId = id("C0SCROLL");
  const start = now.getTime() - SCROLL_MESSAGES * SPACING_MS;
  return [
    {
      _tag: "ConversationUpserted",
      conversation: {
        externalId: conversationId,
        kind: "channel",
        name: "scroll-history",
        topic: null,
        purpose: "Scrollback fixture with rows of varied height",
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
      memberId: members[0] ?? id("U0MAYA"),
      state: "joined",
      at: new Date(start),
    },
    ...Array.from({ length: SCROLL_MESSAGES }, (_, index): ChatChange => {
      const sentAt = new Date(start + index * SPACING_MS);
      return {
        _tag: "MessageUpserted",
        conversationId,
        message: {
          id: tsOf(sentAt),
          sentAt,
          author: {
            _tag: "Member",
            memberId: authorAt(Math.floor(index / SCROLL_GROUP)),
          },
          kind: "message",
          system: null,
          content: scrollContent(index),
          attachments: scrollAttachments(index),
          thread: null,
          editedAt: null,
          restricted: null,
          fileIds: [],
        },
      };
    }),
  ];
};
