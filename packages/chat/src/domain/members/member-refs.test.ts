import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatChange, IncomingMessage } from "../changes";
import { referencedMemberIds, systemMembers } from "./member-refs";

const id = (value: string) => ExternalId.make(value);

const message = (overrides: Partial<IncomingMessage>): IncomingMessage => ({
  id: id("1792900000.000100"),
  sentAt: new Date(0),
  author: { _tag: "Member", memberId: id("U0AUTHOR") },
  kind: "message",
  system: null,
  content: {
    blocks: [
      {
        _tag: "Section",
        inlines: [
          { _tag: "MemberMention", memberId: id("U0MENTION") },
          { _tag: "GroupMention", groupId: id("S0GROUP") },
          { _tag: "Broadcast", range: "here" },
        ],
      },
    ],
  },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  fileIds: [],
  ...overrides,
});

describe("referencedMemberIds", () => {
  test("collects authors, mentions, repliers, system people and reactors once", () => {
    const changes: readonly ChatChange[] = [
      {
        _tag: "MessageUpserted",
        conversationId: id("C0PARITY"),
        message: message({
          thread: {
            rootId: id("1792900000.000100"),
            replyCount: 2,
            replyMemberIds: [id("U0REPLY"), id("U0AUTHOR")],
            latestReplyAt: null,
            broadcast: false,
            locked: false,
          },
        }),
      },
      {
        _tag: "MessageUpserted",
        conversationId: id("C0PARITY"),
        message: message({
          author: {
            _tag: "App",
            appId: id("A0APP"),
            name: "Bot",
            iconUrl: null,
            iconEmoji: null,
            memberId: id("U0BOT"),
          },
          kind: "system",
          system: {
            _tag: "joined",
            memberId: id("U0JOIN"),
            inviterId: id("U0INVITE"),
          },
          content: { blocks: [] },
        }),
      },
      {
        _tag: "ReactionAdded",
        conversationId: id("C0PARITY"),
        messageId: id("1792900000.000100"),
        emoji: "eyes",
        memberId: id("U0REACT"),
        at: new Date(0),
      },
      {
        _tag: "ReactionsReplaced",
        conversationId: id("C0PARITY"),
        messageId: id("1792900000.000100"),
        reactions: [
          { emoji: "tada", memberIds: [id("U0REACT"), id("W0ENTERPRISE")] },
        ],
      },
    ];
    expect(referencedMemberIds(changes)).toEqual([
      "U0AUTHOR",
      "U0MENTION",
      "U0REPLY",
      "U0BOT",
      "U0JOIN",
      "U0INVITE",
      "U0REACT",
      "W0ENTERPRISE",
    ]);
  });

  test("ignores changes that reference nobody", () => {
    expect(
      referencedMemberIds([
        { _tag: "ConversationRemoved", conversationId: id("C0GONE") },
      ])
    ).toEqual([]);
  });
});

describe("systemMembers", () => {
  test("names the joiner and inviter, the leaver and every huddle member", () => {
    expect(
      systemMembers({
        _tag: "joined",
        memberId: id("U0JOIN"),
        inviterId: id("U0INVITE"),
      })
    ).toEqual(["U0JOIN", "U0INVITE"]);
    expect(systemMembers({ _tag: "left", memberId: id("U0LEFT") })).toEqual([
      "U0LEFT",
    ]);
    expect(
      systemMembers({
        _tag: "huddle",
        startedAt: new Date(0),
        endedAt: null,
        memberIds: [id("U0HOST"), id("U0GUEST")],
      })
    ).toEqual(["U0HOST", "U0GUEST"]);
    expect(systemMembers({ _tag: "archived" })).toEqual([]);
    expect(systemMembers(null)).toEqual([]);
  });
});
