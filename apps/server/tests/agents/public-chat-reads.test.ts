import { describe, expect, test } from "bun:test";
import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { Member } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { resolvedLinks } from "../../src/public/handlers/refs";
import { messageContext, threadRootOf } from "../../src/public/message-context";

const WORKSPACE = ChatWorkspaceId.make("chws_acme");
const CONVERSATION = ConversationId.make("chcv_general");
const ROOT = ExternalId.make("1720000000.000100");
const REPLY = ExternalId.make("1720000000.000200");
const ALICE = ExternalId.make("U0ALICE");

const member = (externalId: ExternalId, name: string): Member => ({
  workspaceId: WORKSPACE,
  externalId,
  orgExternalId: null,
  kind: "person",
  name,
  displayName: null,
  title: null,
  email: null,
  avatarUrl: null,
  avatarImages: [],
  timeZone: null,
  pronouns: null,
  fields: [],
  status: null,
  deleted: false,
  guest: false,
  admin: false,
});

const message = (
  id: ExternalId,
  rootId: ExternalId | null,
  text: string
): ChatMessage => ({
  conversationId: CONVERSATION,
  id,
  sentAt: new Date(Number(id) * 1000),
  author: { _tag: "Member", memberId: ALICE },
  kind: "message",
  system: null,
  content: {
    blocks: [
      {
        _tag: "Section",
        inlines: [
          { _tag: "MemberMention", memberId: ALICE },
          { _tag: "Text", text: ` ${text}`, style: { bold: true } },
        ],
      },
    ],
  },
  attachments: [],
  thread:
    rootId === null
      ? null
      : {
          rootId,
          replyCount: 1,
          replyMemberIds: [ALICE],
          latestReplyAt: null,
          broadcast: false,
          locked: false,
          following: false,
          rootPreview: null,
          replyApps: [],
        },
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
});

const page = (
  root: ChatMessage,
  replies: readonly ChatMessage[]
): ThreadPage => ({
  root,
  replies,
  members: [member(ALICE, "alice")],
});

const rootMessage = message(ROOT, ROOT, "ship it?");
const replyMessage = message(REPLY, ROOT, "shipped");

describe("messages_get", () => {
  test("a message outside any thread comes back alone, as markdown", () => {
    const plain = message(ROOT, null, "hello");
    const context = messageContext(page(plain, []), null);

    expect(threadRootOf(plain)).toBeNull();
    expect(context.thread).toBeNull();
    expect(context.message.markdown).toBe("@alice **hello**");
  });

  test("a thread root carries its replies", () => {
    const thread = page(rootMessage, [replyMessage]);
    const context = messageContext(thread, thread);

    expect(threadRootOf(rootMessage)).toBe(ROOT);
    expect(context.message.id).toBe(ROOT);
    expect(context.thread?.replies.map((reply) => reply.markdown)).toEqual([
      "@alice **shipped**",
    ]);
  });

  test("a reply is read inside its root's thread", () => {
    const context = messageContext(
      page(replyMessage, []),
      page(rootMessage, [replyMessage])
    );

    expect(threadRootOf(replyMessage)).toBe(ROOT);
    expect(context.message.id).toBe(REPLY);
    expect(context.thread?.root.markdown).toBe("@alice **ship it?**");
    expect(context.members).toHaveLength(1);
  });
});

describe("refs_resolve", () => {
  const conversation: ObjectSummary = {
    _tag: "Conversation",
    url: "https://acme.slack.com/archives/C0GENERAL/p1720000000000200",
    title: "#general",
    id: CONVERSATION,
    kind: "channel",
    workspaceId: WORKSPACE,
    message: REPLY,
    thread: ROOT,
  };

  test("answers every link in order, with null for links it cannot open", () => {
    const permalink =
      "https://acme.slack.com/archives/C0GENERAL/p1720000000000200?thread_ts=1720000000.000100";
    const resolved = resolvedLinks(
      [permalink, "https://example.com/nothing", permalink],
      { "ChatRef:C0GENERAL@1720000000.000200": conversation }
    );

    expect(resolved.links.map((link) => link.url)).toEqual([
      permalink,
      "https://example.com/nothing",
      permalink,
    ]);
    expect(resolved.links.map((link) => link.object?._tag ?? null)).toEqual([
      "Conversation",
      null,
      "Conversation",
    ]);
  });

  test("a link Avazal knows but cannot see resolves to null", () => {
    expect(
      resolvedLinks(["https://acme.slack.com/lists/T1/F0LIST"], {}).links
    ).toEqual([
      { url: "https://acme.slack.com/lists/T1/F0LIST", object: null },
    ]);
  });
});
