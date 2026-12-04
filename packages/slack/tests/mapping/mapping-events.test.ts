import { describe, expect, test } from "bun:test";
import type { ChatChange, ChatChangeOf } from "@avazal/chat/domain/changes";
import { ExternalId } from "@avazal/schema/chat/ids";
import {
  type EventContext,
  eventChanges,
} from "../../src/mapping/events/to-changes";
import events from "../fixtures/events.json";

const id = (value: string) => ExternalId.make(value);
const SELF = id("U0CBNGCUAKY");
const PARITY = id("C0CBU6N0XKK");
const context: EventContext = {
  authorizedMemberIds: [SELF],
  teamId: id("T0CB9435L4X"),
};

type EventName = keyof typeof events;

const map = (name: EventName) => eventChanges(events[name], context);

const summary = (change: ChatChange) =>
  change._tag === "MessageUpserted"
    ? {
        _tag: change._tag,
        conversationId: change.conversationId,
        id: change.message.id,
        kind: change.message.kind,
        system: change.message.system,
        thread: change.message.thread,
        editedAt: change.message.editedAt,
      }
    : change;

const mapped = (
  name: EventName
): {
  readonly changes: readonly unknown[];
  readonly followUps: readonly unknown[];
} => {
  const result = map(name);
  return { changes: result.changes.map(summary), followUps: result.followUps };
};

const at = (seconds: number) => new Date(seconds * 1000);
const NONE = { changes: [], followUps: [] };

const plainUpsert = (
  conversationId: ExternalId,
  ts: string,
  kind = "message"
) => ({
  _tag: "MessageUpserted",
  conversationId,
  id: id(ts),
  kind,
  system: null,
  thread: null,
  editedAt: null,
});

const noReactions = (conversationId: ExternalId, ts: string) => ({
  _tag: "ReactionsReplaced",
  conversationId,
  messageId: id(ts),
  reactions: [],
});

const reply = (rootTs: string, broadcast: boolean) => ({
  rootId: id(rootTs),
  replyCount: 0,
  replyMemberIds: [],
  latestReplyAt: null,
  broadcast,
  locked: false,
});

describe("message events", () => {
  test("a plain message", () => {
    expect(mapped("message")).toEqual({
      changes: [
        plainUpsert(PARITY, "1792910000.000100"),
        noReactions(PARITY, "1792910000.000100"),
      ],
      followUps: [],
    });
    const [upsert] = map("message").changes;
    expect(
      upsert?._tag === "MessageUpserted" ? upsert.message.content : null
    ).toEqual({
      blocks: [
        {
          _tag: "Section",
          inlines: [
            { _tag: "Text", text: "Morning " },
            { _tag: "Text", text: "all", style: { bold: true } },
          ],
        },
      ],
    });
  });

  test("a reply asks for the thread", () => {
    expect(mapped("reply")).toEqual({
      changes: [
        {
          ...plainUpsert(PARITY, "1792910001.000200"),
          thread: reply("1792910000.000100", false),
        },
        noReactions(PARITY, "1792910001.000200"),
      ],
      followUps: [
        {
          _tag: "FetchReplies",
          conversationId: PARITY,
          rootId: id("1792910000.000100"),
        },
      ],
    });
  });

  test("bot_message, me_message", () => {
    const billing = id("C0CBZASTGE8");
    expect(mapped("botMessage").changes).toEqual([
      plainUpsert(billing, "1792910002.000300", "app"),
      noReactions(billing, "1792910002.000300"),
    ]);
    expect(mapped("meMessage").changes).toEqual([
      plainUpsert(PARITY, "1792910003.000400", "me"),
      noReactions(PARITY, "1792910003.000400"),
    ]);
  });

  test("thread_broadcast is a broadcast reply that asks for the thread", () => {
    expect(mapped("threadBroadcast")).toEqual({
      changes: [
        {
          ...plainUpsert(PARITY, "1792910004.000500"),
          thread: reply("1792910000.000100", true),
        },
        noReactions(PARITY, "1792910004.000500"),
      ],
      followUps: [
        {
          _tag: "FetchReplies",
          conversationId: PARITY,
          rootId: id("1792910000.000100"),
        },
      ],
    });
  });

  test("file_share upserts a Slack Connect file that needs files.info", () => {
    expect(mapped("fileShare").changes[0]).toEqual({
      _tag: "FileUpserted",
      file: {
        id: id("F0CBCONNECT"),
        name: "F0CBCONNECT",
        title: null,
        mimeType: null,
        fileType: null,
        mode: "hosted",
        size: null,
        imageSize: null,
        preview: null,
        durationMs: null,
        editedAt: null,
        access: "check",
        deletedAt: null,
      },
      source: { url: null, thumbUrl: null },
    });
  });

  test("join and topic subtypes", () => {
    expect(mapped("channelJoin").changes[0]).toEqual({
      ...plainUpsert(PARITY, "1792910006.000700", "system"),
      system: { _tag: "joined", memberId: id("U0CBM391DGD"), inviterId: SELF },
    });
    expect(mapped("channelTopic").changes[0]).toEqual({
      ...plainUpsert(PARITY, "1792910007.000800", "system"),
      system: { _tag: "topic", topic: "Ship it" },
    });
  });

  test("a subtype that changes the conversation refetches it; a join does not", () => {
    expect([
      mapped("channelTopic").followUps,
      mapped("channelJoin").followUps,
    ]).toEqual([[{ _tag: "FetchConversation", conversationId: PARITY }], []]);
  });

  test("an unknown subtype becomes an unknown system message", () => {
    expect(mapped("unknownSubtype").changes[0]).toEqual({
      ...plainUpsert(id("D0CBAPPHOME"), "1792910008.000900", "system"),
      system: { _tag: "unknown", subtype: "assistant_app_thread" },
    });
  });

  test("message_changed upserts the new message without touching reactions", () => {
    expect(mapped("messageChanged")).toEqual({
      changes: [
        {
          ...plainUpsert(PARITY, "1792910000.000100"),
          editedAt: at(1_792_910_010),
        },
      ],
      followUps: [],
    });
  });

  test("a bot's message_changed without an edited stamp takes the event time", () => {
    const raw = {
      type: "message",
      subtype: "message_changed",
      channel: PARITY,
      event_ts: "1792910020.000300",
      ts: "1792910020.000300",
      message: {
        type: "message",
        ts: "1792910000.000100",
        bot_id: "B0CBS5SQP50",
        text: "Approved",
      },
      previous_message: {
        type: "message",
        ts: "1792910000.000100",
        bot_id: "B0CBS5SQP50",
        text: "Waiting for approval",
      },
    };
    const [change] = eventChanges(raw, context).changes;
    expect(
      change?._tag === "MessageUpserted" ? change.message.editedAt : undefined
    ).toEqual(at(1_792_910_020));
  });

  test("an unfurl-only message_changed is not an edit", () => {
    const message = {
      type: "message",
      ts: "1792910000.000100",
      bot_id: "B0CBS5SQP50",
      text: "See https://example.com",
    };
    const raw = {
      type: "message",
      subtype: "message_changed",
      channel: PARITY,
      event_ts: "1792910020.000300",
      ts: "1792910020.000300",
      message,
      previous_message: message,
    };
    const [change] = eventChanges(raw, context).changes;
    expect(
      change?._tag === "MessageUpserted" ? change.message.editedAt : undefined
    ).toBeNull();
  });

  test("message_changed replaces reactions when the new message carries them", () => {
    expect(mapped("messageChangedWithReactions").changes).toEqual([
      plainUpsert(PARITY, "1792910000.000100"),
      {
        _tag: "ReactionsReplaced",
        conversationId: PARITY,
        messageId: id("1792910000.000100"),
        reactions: [{ emoji: "wave", memberIds: [SELF] }],
      },
    ]);
  });

  test("message_deleted", () => {
    expect(mapped("messageDeleted")).toEqual({
      changes: [
        {
          _tag: "MessageDeleted",
          conversationId: PARITY,
          messageId: id("1792910000.000100"),
          deletedAt: at(1_792_910_012),
        },
      ],
      followUps: [],
    });
  });

  test("message_replied without a subtype upserts the parent", () => {
    expect(mapped("messageReplied")).toEqual({
      changes: [
        {
          ...plainUpsert(PARITY, "1792910000.000100"),
          thread: {
            rootId: id("1792910000.000100"),
            replyCount: 1,
            replyMemberIds: [id("U0CBQ8M13UN")],
            latestReplyAt: at(1_792_910_001.0002),
            broadcast: false,
            locked: false,
          },
        },
      ],
      followUps: [],
    });
  });
});

describe("reaction and pin events", () => {
  test.each([
    ["reactionAdded", "ReactionAdded", "2026-10-25T06:33:34.000Z"],
    ["reactionRemoved", "ReactionRemoved", "2026-10-25T06:33:35.000Z"],
  ] as const)("%s", (name, tag, at) => {
    expect(mapped(name)).toEqual({
      changes: [
        {
          _tag: tag,
          conversationId: PARITY,
          messageId: id("1792910000.000100"),
          emoji: "eyes",
          memberId: SELF,
          at: new Date(at),
        },
      ],
      followUps: [],
    });
  });

  test("a custom emoji reaction refetches the message for its image", () => {
    const custom = { ...events.reactionAdded, reaction: "autumn" };
    expect(eventChanges(custom, context).followUps).toEqual([
      {
        _tag: "FetchReactions",
        conversationId: PARITY,
        messageId: id("1792910000.000100"),
      },
    ]);
    const toned = { ...events.reactionAdded, reaction: "+1::skin-tone-3" };
    expect(eventChanges(toned, context).followUps).toEqual([]);
    const removed = { ...events.reactionRemoved, reaction: "autumn" };
    expect(eventChanges(removed, context).followUps).toEqual([]);
  });

  test("reactions on files map to nothing; a message reaction maps", () => {
    expect(mapped("reactionOnFile")).toEqual(NONE);
    expect(mapped("reactionAdded").changes).toHaveLength(1);
  });

  test.each([
    ["pinAdded", true],
    ["pinRemoved", false],
  ] as const)("%s sets the message's pin", (name, pinned) => {
    expect(mapped(name)).toEqual({
      changes: [
        {
          _tag: "MessagePinned",
          conversationId: PARITY,
          messageId: id("1792910000.000100"),
          pinned,
        },
      ],
      followUps: [],
    });
  });
});

describe("conversation events", () => {
  const roster = (
    memberId: ExternalId,
    present: boolean,
    conversationId = PARITY
  ): ChatChangeOf<"ConversationMemberSet"> => ({
    _tag: "ConversationMemberSet",
    conversationId,
    memberId,
    present,
  });
  const fetch = (conversationId: ExternalId) => ({
    changes: [],
    followUps: [{ _tag: "FetchConversation", conversationId }],
  });
  const membership = (
    conversationId: string,
    memberId: ExternalId,
    state: "joined" | "left",
    seconds: number,
    closed?: boolean
  ): ChatChangeOf<"MembershipSet"> => ({
    _tag: "MembershipSet",
    conversationId: id(conversationId),
    memberId,
    state,
    ...(closed === undefined ? {} : { closed }),
    at: at(seconds),
  });

  test("channel_created upserts the new channel", () => {
    expect(mapped("channelCreated")).toEqual({
      changes: [
        {
          _tag: "ConversationUpserted",
          conversation: {
            externalId: id("C0CBNEWCHAN"),
            kind: "channel",
            name: "launch",
            topic: null,
            purpose: null,
            dmMemberId: null,
            shared: "none",
            archived: false,
            readOnly: false,
            postingRestricted: false,
            threadsRestricted: false,
            tabs: [],
            huddle: null,
            createdBy: id("U0CBNGCUAKY"),
            createdAt: new Date("2026-10-25T06:33:39.000Z"),
          },
        },
      ],
      followUps: [],
    });
  });

  test.each([
    ["channelRename", "C0CBU6N0XKK"],
    ["channelArchive", "C0CBU6N0XKK"],
    ["channelUnarchive", "C0CBU6N0XKK"],
    ["groupRename", "C0CBU6V93RP"],
    ["groupArchive", "C0CBU6V93RP"],
    ["groupUnarchive", "C0CBU6V93RP"],
  ] as const)("%s refetches the conversation", (name, conversationId) => {
    expect(mapped(name)).toEqual(fetch(id(conversationId)));
  });

  test.each([
    "channelShared",
    "channelUnshared",
    "sharedChannelInviteAccepted",
  ] as const)("%s refetches the conversation and its roster", (name) => {
    expect(mapped(name)).toEqual({
      changes: [],
      followUps: [
        { _tag: "FetchConversation", conversationId: PARITY },
        { _tag: "FetchRoster", conversationId: PARITY },
      ],
    });
  });

  test.each([
    "channel_history_changed",
    "group_history_changed",
    "im_history_changed",
  ])("%s reconciles the conversation it names, or everything", (type) => {
    expect([
      eventChanges({ type, channel: "C0CBU6N0XKK", event_ts: "1.0" }, context),
      eventChanges({ type, latest: "1.0", event_ts: "1.0" }, context),
    ]).toEqual([
      {
        changes: [],
        followUps: [{ _tag: "ReconcileConversation", conversationId: PARITY }],
      },
      { changes: [], followUps: [{ _tag: "ReconcileAll" }] },
    ]);
  });

  test.each([
    "channel_marked",
    "group_marked",
    "im_marked",
    "mpim_marked",
  ])("%s moves the reader's cursor forward", (type) => {
    expect([
      eventChanges(
        { type, channel: "C0CBU6N0XKK", ts: "1700000000.000100" },
        context
      ),
      eventChanges(
        { type, channel: "C0CBU6N0XKK", ts: "0000000000.000000" },
        context
      ),
    ]).toEqual([
      {
        changes: [
          {
            _tag: "ReadCursorSet",
            conversationId: PARITY,
            memberId: SELF,
            messageId: id("1700000000.000100"),
            at: at(1_700_000_000.0001),
            rewind: false,
          },
        ],
        followUps: [],
      },
      NONE,
    ]);
  });

  test("thread_marked moves the reader's thread cursor forward", () => {
    expect(
      eventChanges(
        {
          type: "thread_marked",
          subscription: {
            type: "thread",
            channel: "C0CBU6N0XKK",
            thread_ts: "1700000000.000100",
            last_read: "1700000000.000200",
            active: false,
            unread_count: 0,
          },
          event_ts: "1700000001.000000",
        },
        context
      )
    ).toEqual({
      changes: [
        {
          _tag: "ThreadStateSet",
          conversationId: PARITY,
          rootId: id("1700000000.000100"),
          memberId: SELF,
          lastRead: {
            messageId: id("1700000000.000200"),
            at: at(1_700_000_000.0002),
          },
          rewind: false,
          source: "provider",
        },
      ],
      followUps: [],
    });
  });

  test("thread subscribe and unsubscribe set follow without moving the read cursor", () => {
    const types = ["thread_subscribed", "thread_unsubscribed"];
    expect(
      types.map(
        (type) =>
          eventChanges(
            {
              type,
              subscription: {
                channel: PARITY,
                thread_ts: "1700000000.000100",
              },
            },
            context
          ).changes
      )
    ).toEqual(
      [true, false].map((following) => [
        {
          _tag: "ThreadStateSet",
          conversationId: PARITY,
          rootId: id("1700000000.000100"),
          memberId: SELF,
          following,
          lastRead: null,
          rewind: false,
          source: "provider",
        },
      ])
    );
  });

  test("channel_id_changed moves to the new id", () => {
    expect(
      eventChanges(
        {
          type: "channel_id_changed",
          old_channel_id: "C0CBOLDID",
          new_channel_id: "C0CBNEWID",
          event_ts: "1.0",
        },
        context
      )
    ).toEqual({
      changes: [
        { _tag: "ConversationRemoved", conversationId: id("C0CBOLDID") },
      ],
      followUps: [
        { _tag: "FetchConversation", conversationId: id("C0CBNEWID") },
        { _tag: "ReconcileConversation", conversationId: id("C0CBNEWID") },
      ],
    });
  });

  test.each([
    ["mpim_open", false],
    ["mpim_close", true],
  ] as const)("%s sets the closed flag like group_open", (type, closed) => {
    expect(
      eventChanges(
        {
          type,
          user: "U0CBNGCUAKY",
          channel: "C0CBQDNEGDU",
          event_ts: "1792910031.000100",
        },
        context
      ).changes
    ).toEqual([
      membership("C0CBQDNEGDU", SELF, "joined", 1_792_910_031.0001, closed),
    ]);
  });

  test("channel_deleted removes it", () => {
    expect(mapped("channelDeleted")).toEqual({
      changes: [{ _tag: "ConversationRemoved", conversationId: PARITY }],
      followUps: [],
    });
  });

  test("channel_left and group_left leave for every authorized member", () => {
    expect(
      eventChanges(events.channelLeft, {
        ...context,
        authorizedMemberIds: [SELF, id("U0CBOTHER")],
      }).changes
    ).toEqual([
      membership("C0CBU6N0XKK", SELF, "left", 1_792_910_024.0001),
      roster(SELF, false),
      membership("C0CBU6N0XKK", id("U0CBOTHER"), "left", 1_792_910_024.0001),
      roster(id("U0CBOTHER"), false),
    ]);
    expect(mapped("groupLeft").changes).toEqual([
      membership("C0CBU6V93RP", SELF, "left", 1_792_910_025.0001),
      roster(SELF, false, id("C0CBU6V93RP")),
    ]);
  });

  test.each([
    ["groupOpen", "C0CBQDNEGDU", 1_792_910_031.0001, false],
    ["groupClose", "C0CBQDNEGDU", 1_792_910_032.0001, true],
    ["imOpen", "D0CBNEWDM", 1_792_910_034.0001, false],
    ["imClose", "D0CBNEWDM", 1_792_910_035.0001, true],
  ] as const)("%s sets the closed flag", (name, conversationId, seconds, closed) => {
    expect(mapped(name)).toEqual({
      changes: [membership(conversationId, SELF, "joined", seconds, closed)],
      followUps: [],
    });
  });

  test("im_created upserts the DM and joins the creator", () => {
    expect(mapped("imCreated").changes).toEqual([
      {
        _tag: "ConversationUpserted",
        conversation: {
          externalId: id("D0CBNEWDM"),
          kind: "dm",
          name: null,
          topic: null,
          purpose: null,
          dmMemberId: id("U0CBQ8M13UN"),
          shared: "none",
          archived: false,
          readOnly: false,
          postingRestricted: false,
          threadsRestricted: false,
          tabs: [],
          huddle: null,
          createdAt: new Date("2026-10-25T06:33:53.000Z"),
        },
      },
      membership("D0CBNEWDM", SELF, "joined", 1_792_910_033.0001),
    ]);
  });

  test("member_joined_channel fetches the conversation only for an authorized member", () => {
    expect(mapped("memberJoinedOther")).toEqual({
      changes: [
        membership(
          "C0CBU6N0XKK",
          id("U0CBM391DGD"),
          "joined",
          1_792_910_036.0001
        ),
        roster(id("U0CBM391DGD"), true),
      ],
      followUps: [],
    });
    expect(mapped("memberJoinedSelf")).toEqual({
      changes: [
        membership("C0CBU6N0XKK", SELF, "joined", 1_792_910_037.0001),
        roster(SELF, true),
      ],
      followUps: [{ _tag: "FetchConversation", conversationId: PARITY }],
    });
  });

  test("member_left_channel", () => {
    expect(mapped("memberLeft")).toEqual({
      changes: [
        membership(
          "C0CBU6N0XKK",
          id("U0CBM391DGD"),
          "left",
          1_792_910_038.0001
        ),
        roster(id("U0CBM391DGD"), false),
      ],
      followUps: [],
    });
  });
});

describe("workspace events", () => {
  test("file_shared and file_change fetch the file they name", () => {
    const fetchFile = {
      changes: [],
      followUps: [{ _tag: "FetchFile", fileId: id("F0CBFILE001") }],
    };
    expect([mapped("fileShared"), mapped("fileChange")]).toEqual([
      fetchFile,
      fetchFile,
    ]);
  });

  test("file_change names the person who edited the file", () => {
    expect(
      eventChanges(
        { type: "file_change", file_id: "F0CBFILE003", user_id: "U0CBEDITOR" },
        context
      )
    ).toEqual({
      changes: [],
      followUps: [
        {
          _tag: "FetchFile",
          fileId: id("F0CBFILE003"),
          editorId: id("U0CBEDITOR"),
        },
      ],
    });
  });

  test.each([
    "file_public",
    "file_created",
    "file_unshared",
  ])("%s fetches the file", (type) => {
    expect(eventChanges({ type, file_id: "F0CBFILE002" }, context)).toEqual({
      changes: [],
      followUps: [{ _tag: "FetchFile", fileId: id("F0CBFILE002") }],
    });
  });

  test.each([
    "subteam_created",
    "subteam_updated",
    "subteam_members_changed",
    "subteam_self_added",
    "subteam_self_removed",
  ])("%s refetches the usergroups", (type) => {
    expect(
      eventChanges({ type, subteam: { id: "S0CBTEAM" } }, context)
    ).toEqual({ changes: [], followUps: [{ _tag: "FetchUsergroups" }] });
  });

  test("user_profile_changed upserts the member like user_change", () => {
    expect(
      eventChanges(
        { ...events.userChange, type: "user_profile_changed" },
        context
      )
    ).toEqual(map("userChange"));
  });

  test("file_deleted", () => {
    expect(mapped("fileDeleted")).toEqual({
      changes: [
        {
          _tag: "FileDeleted",
          fileId: id("F0CBFILE001"),
          deletedAt: at(1_792_910_041.0001),
        },
      ],
      followUps: [],
    });
  });

  test("user_change upserts the member", () => {
    expect(mapped("userChange").changes).toEqual([
      {
        _tag: "MemberUpserted",
        member: {
          externalId: id("U0CBQ8M13UN"),
          orgExternalId: id("T0CB9435L4X"),
          kind: "person",
          name: "Maya Chen",
          displayName: "Maya",
          title: "Design lead",
          email: "maya@example.com",
          avatarUrl: "https://avatars.slack-edge.com/maya_192.png",
          avatarImages: [
            { url: "https://avatars.slack-edge.com/maya_192.png", width: 192 },
          ],
          timeZone: "Europe/London",
          pronouns: null,
          fields: [],
          status: {
            emoji: ":palm_tree:",
            text: "Back Monday",
            expiresAt: null,
          },
          deleted: false,
          guest: false,
          admin: false,
        },
      },
    ]);
  });

  test("team_join and user_status_changed upsert the member", () => {
    const member = (name: EventName) => {
      const [change] = map(name).changes;
      return change?._tag === "MemberUpserted" ? change.member : null;
    };
    expect(member("teamJoin")).toMatchObject({
      externalId: id("U0CBNEWBIE"),
      name: "New Person",
      displayName: null,
      guest: true,
    });
    expect(member("userStatusChanged")?.status).toEqual({
      emoji: ":calendar:",
      text: "In a meeting",
      expiresAt: at(1_792_913_600),
    });
  });

  test("user_huddle_changed reports the call and keeps presence as it was", () => {
    expect(mapped("userHuddleChanged").changes).toEqual([
      {
        _tag: "PresenceSeen",
        memberId: id("U0CBQ8M13UN"),
        inCall: true,
        at: at(1_792_910_045.0001),
      },
    ]);
  });

  test.each([
    [
      "dndUpdatedUser",
      "U0CBQ8M13UN",
      1_792_910_046.0001,
      undefined,
      { start: at(1_792_900_000), end: at(1_792_920_000) },
    ],
    [
      "dndUpdatedSnoozed",
      "U0CBNGCUAKY",
      1_792_910_047.0001,
      at(1_792_911_000),
      { start: at(1_792_950_000), end: at(1_792_980_000) },
    ],
    ["dndOff", "U0CBQ8M13UN", 1_792_910_048.0001, undefined, null],
  ] as const)("%s changes only the DND fields Slack supplies", (name, memberId, seconds, dndUntil, dndSchedule) => {
    expect(mapped(name).changes).toEqual([
      {
        _tag: "PresenceSeen",
        memberId: id(memberId),
        ...(dndUntil === undefined ? {} : { dndUntil }),
        dndSchedule,
        at: at(seconds),
      },
    ]);
  });

  test("a partial enabled flag without a window does not clear a schedule", () => {
    const event = events.dndUpdatedSnoozed;
    expect(
      eventChanges(
        {
          ...event,
          dnd_status: { dnd_enabled: true, snooze_enabled: false },
        },
        context
      ).changes
    ).toEqual([
      {
        _tag: "PresenceSeen",
        memberId: SELF,
        dndUntil: null,
        at: at(1_792_910_047.0001),
      },
    ]);
  });

  test("a snooze-only end update clears the snooze without replacing a schedule", () => {
    const event = events.dndUpdatedSnoozed;
    expect(
      eventChanges({ ...event, dnd_status: { snooze_enabled: false } }, context)
        .changes
    ).toEqual([
      {
        _tag: "PresenceSeen",
        memberId: SELF,
        dndUntil: null,
        at: at(1_792_910_047.0001),
      },
    ]);
  });

  test.each([
    [
      "emojiAdd",
      [
        {
          name: "partyparrot",
          url: "https://emoji.slack-edge.com/T0CB9435L4X/partyparrot/abc.gif",
          aliasFor: null,
        },
      ],
      [],
    ],
    ["emojiAlias", [{ name: "shipit", url: null, aliasFor: "squirrel" }], []],
    ["emojiRemove", [], ["partyparrot", "shipit"]],
    [
      "emojiRename",
      [
        {
          name: "autumn-leaf",
          url: "https://emoji.slack-edge.com/T0CB9435L4X/autumn-leaf/def.png",
          aliasFor: null,
        },
      ],
      ["autumn"],
    ],
  ] as const)("%s", (name, added, removed) => {
    expect(mapped(name)).toEqual({
      changes: [{ _tag: "EmojiChanged", added, removed }],
      followUps: [],
    });
  });

  test("tokens_revoked and app_uninstalled become follow-ups", () => {
    expect(mapped("tokensRevoked")).toEqual({
      changes: [],
      followUps: [{ _tag: "RevokeMembers", memberIds: [SELF] }],
    });
    expect(mapped("appUninstalled")).toEqual({
      changes: [],
      followUps: [{ _tag: "Uninstalled" }],
    });
  });

  test("team_rename and team_domain_change refresh the workspace", () => {
    const refresh = { changes: [], followUps: [{ _tag: "RefreshTeam" }] };
    expect([mapped("teamRename"), mapped("teamDomainChange")]).toEqual([
      refresh,
      refresh,
    ]);
  });
});

describe("fallbacks", () => {
  test.each([
    "unknownType",
    "malformedMessage",
    "malformedReaction",
    "malformedDeleted",
  ] as const)("%s maps to nothing", (name) => {
    expect(mapped(name)).toEqual(NONE);
  });

  test("payloads of the wrong shape never throw and are marked undecodable", () => {
    expect(
      eventChanges({ type: "message", channel: "", ts: "1.0" }, context)
    ).toEqual({ ...NONE, undecodable: true });
    expect(
      eventChanges({ type: "emoji_changed", subtype: "add" }, context)
    ).toEqual({ ...NONE, undecodable: true });
    expect(eventChanges({ type: "user_change", user: "U1" }, context)).toEqual({
      ...NONE,
      undecodable: true,
    });
    expect(
      eventChanges({ type: "message", channel: "C1", ts: "1.0" }, context)
        .changes
    ).toHaveLength(2);
  });
});
