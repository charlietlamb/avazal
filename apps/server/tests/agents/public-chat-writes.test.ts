import { describe, expect, test } from "bun:test";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  type Member,
  MemberId,
  OrganizationId,
  UserId,
} from "@avazal/schema/principal";
import { AgentAuthentication } from "@avazal/schema/public/agent-authentication";
import { PublicChannelsApi } from "@avazal/schema/public/channels";
import { PublicListItemsApi } from "@avazal/schema/public/list-items";
import { PublicMessageActionsApi } from "@avazal/schema/public/message-actions";
import { PublicPeopleApi } from "@avazal/schema/public/people";
import { PublicLaterApi } from "@avazal/schema/public/saved";
import { PublicCanvasesApi } from "@avazal/schema/public/surfaces";
import { PublicTodosApi } from "@avazal/schema/public/todos";
import { TaskComments } from "@avazal/schema/tasks/comments";
import { Task, type TaskField, TaskSource } from "@avazal/schema/tasks/tasks";
import {
  HttpApi,
  HttpApiBuilder,
  type HttpApp,
  HttpServer,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Layer, Schema } from "effect";
import { PublicChannelsLive } from "../../src/public/handlers/channels";
import { PublicListItemsLive } from "../../src/public/handlers/list-items";
import { PublicMessageActionsLive } from "../../src/public/handlers/message-actions";
import { PublicPeopleLive } from "../../src/public/handlers/people";
import { PublicLaterLive } from "../../src/public/handlers/saved";
import { PublicCanvasesLive } from "../../src/public/handlers/surfaces";
import { PublicTodosLive } from "../../src/public/handlers/todos";
import { internalApiLayer } from "../../src/public/internal-api";

class ChatApi extends HttpApi.make("avazal")
  .add(PublicTodosApi)
  .add(PublicListItemsApi)
  .add(PublicMessageActionsApi)
  .add(PublicChannelsApi)
  .add(PublicLaterApi)
  .add(PublicPeopleApi)
  .add(PublicCanvasesApi) {}

const WORKSPACE = ChatWorkspaceId.make("chws_acme");
const CONVERSATION = ConversationId.make("chcv_general");
const LIST = ExternalId.make("F0LIST");
const ITEM = ExternalId.make("Rec0ITEM");
const MESSAGE = ExternalId.make("1720000000.000100");
const BOB = ExternalId.make("U0BOB");
const ITEM_PATH = `/v1/chat/conversations/${CONVERSATION}/lists/${LIST}/items/${ITEM}`;

const member: Member = {
  _tag: "Member",
  userId: UserId.make("user_1"),
  organizationId: OrganizationId.make("org_1"),
  memberId: MemberId.make("member_1"),
  role: "owner",
};

const field = (
  id: string,
  role: TaskField["role"],
  type: TaskField["type"]
): TaskField => ({ id, name: id, type, role, editable: true, system: false });

const task: Task = {
  id: ITEM,
  values: {},
  createdAt: null,
  createdBy: null,
  updatedAt: null,
  comments: 0,
  position: null,
  viewPositions: {},
};

const list = (fields: readonly TaskField[]): TaskSource => ({
  ref: { _tag: "SlackList", conversationId: CONVERSATION, fileId: LIST },
  title: "Launch tracker",
  fields,
  tasks: [task],
  members: [],
  link: null,
  capabilities: { create: true, comments: "native" },
  views: [],
  defaultView: null,
});

const comment: ChatMessage = {
  conversationId: CONVERSATION,
  id: MESSAGE,
  sentAt: new Date(1_720_000_000_000),
  author: { _tag: "Member", memberId: BOB },
  kind: "message",
  system: null,
  content: { blocks: [] },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
};

interface Seen {
  readonly body: unknown;
  readonly method: string;
  readonly url: string;
}

const json = <A, I>(schema: Schema.Schema<A, I>, value: A) =>
  HttpServerResponse.unsafeJson(Schema.encodeSync(schema)(value));

const commentAt = (second: number): ChatMessage => ({
  ...comment,
  id: ExternalId.make(`1720000${second}.000100`),
  sentAt: new Date(1_720_000_000_000 + second * 1000),
});

const commentPage = (url: string): TaskComments =>
  url.includes("cursor=next")
    ? {
        messages: [commentAt(4)],
        members: [],
        nextCursor: null,
        hasMore: false,
      }
    : {
        messages: [commentAt(3), commentAt(1), commentAt(2)],
        members: [],
        nextCursor: "next",
        hasMore: true,
      };

const answer = (fields: readonly TaskField[], { method, url }: Seen) => {
  if (method === "GET" && url.includes(`${ITEM_PATH}/comments`)) {
    return json(TaskComments, commentPage(url));
  }
  if (method === "GET" && url.endsWith(`/lists/${LIST}`)) {
    return json(TaskSource, list(fields));
  }
  if (method === "PATCH" && url.endsWith(ITEM_PATH)) {
    return json(Task, task);
  }
  if (method === "POST" && url.endsWith(`${ITEM_PATH}/comments`)) {
    return json(ChatMessage, comment);
  }
  return HttpServerResponse.empty({ status: 204 });
};

const chatApi = (dashboard: HttpApp.Default) =>
  HttpApiBuilder.toWebHandler(
    Layer.mergeAll(
      HttpApiBuilder.api(ChatApi).pipe(
        Layer.provide([
          PublicTodosLive,
          PublicListItemsLive,
          PublicMessageActionsLive,
          PublicChannelsLive,
          PublicLaterLive,
          PublicPeopleLive,
          PublicCanvasesLive,
        ]),
        Layer.provide(
          Layer.succeed(AgentAuthentication, Effect.succeed(member))
        ),
        Layer.provide(internalApiLayer(dashboard))
      ),
      HttpServer.layerContext
    )
  );

const callAs = async (
  fields: readonly TaskField[],
  tool: string,
  input: Readonly<Record<string, unknown>>
) => {
  const seen: Seen[] = [];
  const dashboard = Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const body = yield* request.json.pipe(Effect.orElseSucceed(() => null));
    const call = { method: request.method, url: request.url, body };
    seen.push(call);
    return answer(fields, call);
  });
  const { handler, dispose } = chatApi(dashboard);
  const response = await handler(
    new Request(`http://avazal.test/v1/${tool.replace("_", ".")}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    })
  );
  const result = { status: response.status, body: await response.text() };
  await dispose();
  return { result, seen };
};

const ref = { conversationId: CONVERSATION, fileId: LIST, itemId: ITEM };
const done = field("Col0Done", "done", { _tag: "Checkbox" });
const assignee = field("Col0Who", "assignee", { _tag: "Person", multi: true });
const writes = (seen: readonly Seen[]) =>
  seen.filter(({ method }) => method !== "GET");

describe("todos_complete", () => {
  test("ticks the list's done checkbox", async () => {
    const { result, seen } = await callAs([done], "todos_complete", ref);

    expect(result.status).toBe(200);
    expect(writes(seen)).toEqual([
      {
        method: "PATCH",
        url: expect.stringContaining(ITEM_PATH),
        body: {
          fieldId: "Col0Done",
          value: { _tag: "Checkbox", checked: true },
        },
      },
    ]);
  });

  test("done false unticks it", async () => {
    const { seen } = await callAs([done], "todos_complete", {
      ...ref,
      done: false,
    });

    expect(writes(seen)[0]?.body).toMatchObject({
      value: { _tag: "Checkbox", checked: false },
    });
  });

  test("a list without a done checkbox is rejected without writing", async () => {
    const { result, seen } = await callAs([assignee], "todos_complete", ref);

    expect(result.status).toBeGreaterThanOrEqual(400);
    expect(JSON.parse(result.body)).toMatchObject({ _tag: "ChatRejected" });
    expect(writes(seen)).toEqual([]);
  });
});

describe("todos_assign", () => {
  test("sets the assignee field to the given people", async () => {
    const { seen } = await callAs([done, assignee], "todos_assign", {
      ...ref,
      memberIds: [BOB],
    });

    expect(writes(seen)[0]?.body).toEqual({
      fieldId: "Col0Who",
      value: { _tag: "People", ids: [BOB] },
    });
  });

  test("no one clears it", async () => {
    const { seen } = await callAs([assignee], "todos_assign", {
      ...ref,
      memberIds: [],
    });

    expect(writes(seen)[0]?.body).toEqual({
      fieldId: "Col0Who",
      value: { _tag: "Empty" },
    });
  });
});

describe("lists_item_comments", () => {
  test("pages through every comment across Slack's pages, oldest first in each", async () => {
    const ids: string[] = [];
    let cursor: string | null | undefined;
    do {
      const { result } = await callAs([], "lists_item_comments", {
        ...ref,
        limit: 2,
        ...(cursor === undefined ? {} : { cursor }),
      });
      const page = JSON.parse(result.body) as {
        items: { id: string; markdown: string }[];
        nextCursor: string | null;
      };
      ids.push(...page.items.map(({ id }) => id));
      cursor = page.nextCursor;
    } while (cursor !== null);

    expect(ids).toEqual([1, 2, 3, 4].map((second) => commentAt(second).id));
  });
});

describe("chat writes reach the dashboard route the app uses", () => {
  test("lists_item_comment posts plain text as rich text", async () => {
    const { result, seen } = await callAs([], "lists_item_comment", {
      ...ref,
      text: "Shipped",
    });

    expect(result.status).toBe(200);
    expect(seen).toEqual([
      {
        method: "POST",
        url: expect.stringContaining(`${ITEM_PATH}/comments`),
        body: {
          content: {
            blocks: [
              {
                _tag: "Section",
                inlines: [{ _tag: "Text", text: "Shipped" }],
              },
            ],
          },
        },
      },
    ]);
  });

  test("messages_unreact removes the reaction", async () => {
    const { seen } = await callAs([], "messages_unreact", {
      conversationId: CONVERSATION,
      messageId: MESSAGE,
      emoji: "eyes",
    });

    expect(seen.map(({ method, url }) => [method, url])).toEqual([
      [
        "DELETE",
        expect.stringContaining(
          `/conversations/${CONVERSATION}/messages/${MESSAGE}/reactions/eyes`
        ),
      ],
    ]);
  });

  test("messages_mark_unread marks unread from the message", async () => {
    const { seen } = await callAs([], "messages_mark_unread", {
      conversationId: CONVERSATION,
      messageId: MESSAGE,
    });

    expect(seen).toEqual([
      {
        method: "POST",
        url: expect.stringContaining("/v1/realtime/read"),
        body: {
          conversationId: CONVERSATION,
          messageId: MESSAGE,
          unread: true,
        },
      },
    ]);
  });

  test("conversations_join acts on the channel", async () => {
    const { seen } = await callAs([], "conversations_join", {
      conversationId: CONVERSATION,
    });

    expect(seen.map(({ method, url }) => [method, url])).toEqual([
      ["POST", expect.stringContaining(`/conversations/${CONVERSATION}/join`)],
    ]);
  });

  test("later_save keeps the message for later as an Avazal save", async () => {
    const { seen } = await callAs([], "later_save", {
      conversationId: CONVERSATION,
      messageId: MESSAGE,
    });

    expect(seen[0]?.body).toEqual({
      conversationId: CONVERSATION,
      messageId: MESSAGE,
      source: "avazal",
    });
  });

  test("canvases_comment anchors a new thread on the passage's text", async () => {
    const { seen } = await callAs([], "canvases_comment", {
      conversationId: CONVERSATION,
      fileId: LIST,
      block: "Launch plan",
      text: "Is this still current?",
    });

    expect(seen).toEqual([
      {
        method: "POST",
        url: expect.stringContaining(
          `/conversations/${CONVERSATION}/canvases/${LIST}/comments`
        ),
        body: {
          block: "Launch plan",
          content: {
            blocks: [
              {
                _tag: "Section",
                inlines: [{ _tag: "Text", text: "Is this still current?" }],
              },
            ],
          },
        },
      },
    ]);
  });

  test("canvases_reply posts into the thread like a list comment", async () => {
    const { result, seen } = await callAs([], "canvases_reply", {
      conversationId: CONVERSATION,
      fileId: LIST,
      threadId: ITEM,
      text: "Yes",
    });

    expect(result.status).toBe(200);
    expect(seen.map(({ method, url }) => [method, url])).toEqual([
      ["POST", expect.stringContaining(`${ITEM_PATH}/comments`)],
    ]);
  });

  test("people_get reads the member's profile in the workspace", async () => {
    const { seen } = await callAs([], "people_get", {
      workspaceId: WORKSPACE,
      memberId: BOB,
    });

    expect(seen[0]?.url).toContain(`/workspaces/${WORKSPACE}/members/${BOB}`);
  });
});
