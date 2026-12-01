import { describe, expect, test } from "bun:test";
import {
  ConversationDetail,
  MessagePage,
  ThreadPage,
} from "@avazal/schema/chat/api/read";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { PublicConversation } from "@avazal/schema/public/conversations";
import type { PublicMessage } from "@avazal/schema/public/messages";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { ResolvedRefs } from "@avazal/schema/refs/refs-api";
import { HttpServerResponse } from "@effect/platform";
import { Schema } from "effect";
import { type Answer, CONVERSATION, callAs } from "./public-chat-harness";

const WORKSPACE = ChatWorkspaceId.make("chws_acme");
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

const conversation: Conversation = {
  id: CONVERSATION,
  workspaceId: WORKSPACE,
  externalId: ExternalId.make("C0GENERAL"),
  kind: "channel",
  name: "general",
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
  latestMessageAt: null,
};

const rootMessage = message(ROOT, ROOT, "ship it?");
const replyMessage = message(REPLY, ROOT, "shipped");
const plainMessage = message(ROOT, null, "hello");

const json = <A, I>(schema: Schema.Schema<A, I>, value: A) =>
  HttpServerResponse.unsafeJson(Schema.encodeSync(schema)(value));

const threadPage = (root: ChatMessage, replies: readonly ChatMessage[]) =>
  json(ThreadPage, { root, replies, members: [member(ALICE, "alice")] });

const repliesOf =
  (pages: Readonly<Record<string, ReturnType<typeof threadPage>>>): Answer =>
  ({ url }) =>
    pages[url.split("/messages/")[1]?.split("/")[0] ?? ""] ??
    HttpServerResponse.empty({ status: 404 });

const read = async (answer: Answer, tool: string, id: string) => {
  const { result, seen } = await callAs(answer, tool, { id });
  return {
    status: result.status,
    body: result.body === "" ? null : JSON.parse(result.body),
    seen,
  };
};

interface Context {
  readonly message: PublicMessage;
  readonly thread: {
    readonly root: PublicMessage;
    readonly replies: readonly PublicMessage[];
  } | null;
}

describe("messages_get", () => {
  test("a message outside any thread comes back alone, as markdown, with its url", async () => {
    const { status, body } = await read(
      repliesOf({ [ROOT]: threadPage(plainMessage, []) }),
      "messages_get",
      `${CONVERSATION}@${ROOT}`
    );
    const context = body as Context;

    expect(status).toBe(200);
    expect(context.thread).toBeNull();
    expect(context.message.id).toBe(`${CONVERSATION}@${ROOT}`);
    expect(context.message.markdown).toBe("@alice **hello**");
    expect(context.message.url).toBe(objectUrl(CONVERSATION, ROOT));
    expect(context.message.conversation).toBe(CONVERSATION);
    expect(context.message.state).toBe("sent");
  });

  test("a thread root carries its replies, each with an id and url", async () => {
    const { body } = await read(
      repliesOf({ [ROOT]: threadPage(rootMessage, [replyMessage]) }),
      "messages_get",
      `${CONVERSATION}@${ROOT}`
    );
    const context = body as Context;

    expect(context.message.id).toBe(`${CONVERSATION}@${ROOT}`);
    expect(context.message.thread).toBeNull();
    expect(context.thread?.root.id).toBe(`${CONVERSATION}@${ROOT}`);
    expect(context.thread?.replies.map(({ markdown }) => markdown)).toEqual([
      "@alice **shipped**",
    ]);
    expect(context.thread?.replies.map(({ url }) => url)).toEqual([
      objectUrl(CONVERSATION, REPLY),
    ]);
    expect(context.thread?.replies.map(({ thread }) => thread)).toEqual([
      `${CONVERSATION}@${ROOT}`,
    ]);
  });

  test("a reply is read inside its root's thread", async () => {
    const { body, seen } = await read(
      repliesOf({
        [REPLY]: threadPage(replyMessage, []),
        [ROOT]: threadPage(rootMessage, [replyMessage]),
      }),
      "messages_get",
      `${CONVERSATION}@${REPLY}`
    );
    const context = body as Context;

    expect(context.message.id).toBe(`${CONVERSATION}@${REPLY}`);
    expect(context.message.thread).toBe(`${CONVERSATION}@${ROOT}`);
    expect(context.thread?.root.markdown).toBe("@alice **ship it?**");
    expect(context.thread?.root.url).toBe(objectUrl(CONVERSATION, ROOT));
    expect(seen.map(({ url }) => url)).toEqual([
      expect.stringContaining(`/messages/${REPLY}/replies`),
      expect.stringContaining(`/messages/${ROOT}/replies`),
    ]);
  });

  test("a message that is not there is a 404", async () => {
    const { status } = await read(
      repliesOf({}),
      "messages_get",
      `${CONVERSATION}@${ROOT}`
    );

    expect(status).toBe(404);
  });

  test("an id that is not a message is refused naming what it takes", async () => {
    const { status, body } = await read(
      repliesOf({}),
      "messages_get",
      "doc_not_a_message"
    );

    expect(status).toBeGreaterThanOrEqual(400);
    expect(body).toMatchObject({ _tag: "Unsupported" });
  });
});

describe("conversations_get", () => {
  const answer: Answer = ({ url }) => {
    if (url.includes("/messages")) {
      return json(MessagePage, {
        conversation,
        messages: [rootMessage, replyMessage],
        members: [member(ALICE, "alice")],
        readCursor: null,
        hasOlder: true,
        hasNewer: false,
        backfilling: false,
      });
    }
    return json(ConversationDetail, {
      conversation,
      memberCount: 12,
      createdBy: null,
      createdAt: null,
    });
  };

  test("the conversation and every message in it carry a url", async () => {
    const { status, body } = await read(
      answer,
      "conversations_get",
      CONVERSATION
    );
    const detail = body as {
      conversation: PublicConversation;
      messages: PublicMessage[];
      hasOlder: boolean;
      draft: PublicMessage | null;
    };

    expect(status).toBe(200);
    expect(detail.conversation).toMatchObject({
      id: CONVERSATION,
      url: objectUrl(CONVERSATION),
      source: "slack",
      title: "general",
      kind: "channel",
    });
    expect(detail.messages.map(({ url }) => url)).toEqual([
      objectUrl(CONVERSATION, REPLY),
      objectUrl(CONVERSATION, ROOT),
    ]);
    expect(detail.messages.map(({ markdown }) => markdown)).toEqual([
      "@alice **shipped**",
      "@alice **ship it?**",
    ]);
    expect(detail.hasOlder).toBe(true);
    expect(detail.draft).toBeNull();
  });
});

describe("search_resolve", () => {
  const summary: ObjectSummary = {
    _tag: "Conversation",
    url: "https://acme.slack.com/archives/C0GENERAL/p1720000000000200",
    title: "#general",
    id: CONVERSATION,
    kind: "channel",
    workspaceId: WORKSPACE,
    message: REPLY,
    thread: ROOT,
  };
  const permalink =
    "https://acme.slack.com/archives/C0GENERAL/p1720000000000200?thread_ts=1720000000.000100";

  const resolve = async (
    urls: readonly string[],
    found: Schema.Schema.Type<typeof ResolvedRefs>
  ) => {
    const { result } = await callAs(
      () => json(ResolvedRefs, found),
      "search_resolve",
      { urls }
    );
    return JSON.parse(result.body) as {
      links: { url: string; object: { _tag: string } | null }[];
    };
  };

  test("answers every link in order, with null for links it cannot open", async () => {
    const resolved = await resolve(
      [permalink, "https://example.com/nothing", permalink],
      { "ChatRef:C0GENERAL@1720000000.000200": summary }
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

  test("a link Avazal knows but cannot see resolves to null", async () => {
    const url = "https://acme.slack.com/lists/T1/F0LIST";

    expect((await resolve([url], {})).links).toEqual([{ url, object: null }]);
  });
});
