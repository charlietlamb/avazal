import { describe, expect, test } from "bun:test";
import type { TaskUpdateInput } from "@avazal/ambient/services/ambient-effects";
import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { ConversationDetail, ThreadPage } from "@avazal/schema/chat/api/read";
import type {
  Member as ChatMember,
  Conversation,
} from "@avazal/schema/chat/chat";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { ChatMessage } from "@avazal/schema/chat/messages/message";
import { ChatDraft } from "@avazal/schema/chat/messages/saved";
import { AgentId, type Member, OrganizationId } from "@avazal/schema/principal";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { TaskComments } from "@avazal/schema/tasks/comments";
import type { ItemMove } from "@avazal/schema/tasks/item-move";
import {
  ChoiceOptionId,
  Task,
  type TaskField,
  TaskFieldId,
  TaskSource,
} from "@avazal/schema/tasks/tasks";
import { HttpServerResponse } from "@effect/platform";
import { Schema } from "effect";
import {
  type Answer,
  CONVERSATION,
  callAs,
  MESSAGE,
  person,
  type Seen,
  writes,
} from "./public-chat-harness";

const WORKSPACE = ChatWorkspaceId.make("chws_acme");
const LIST = ExternalId.make("F0LIST");
const ITEM = ExternalId.make("Rec0ITEM");
const BOB = ExternalId.make("U0BOB");
const ITEM_PATH = `/v1/chat/conversations/${CONVERSATION}/lists/${LIST}/items/${ITEM}`;
const LIST_ID = `${CONVERSATION}/${LIST}`;
const TASK_ID = `${LIST_ID}/${ITEM}`;
const MESSAGE_ID = `${CONVERSATION}@${MESSAGE}`;

const field = (
  id: string,
  role: TaskField["role"],
  type: TaskField["type"]
): TaskField => ({
  id: TaskFieldId.make(id),
  name: id,
  type,
  role,
  editable: true,
  system: false,
  origin: "source",
  sync: null,
});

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

const list = (
  fields: readonly TaskField[],
  values: Task["values"] = {}
): TaskSource => ({
  ref: { _tag: "SlackList", conversationId: CONVERSATION, fileId: LIST },
  title: "Launch tracker",
  fields,
  tasks: [{ ...task, values }],
  members: [],
  link: null,
  capabilities: { create: true, comments: "native" },
  views: [],
  defaultView: null,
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

const bob: ChatMember = {
  workspaceId: WORKSPACE,
  externalId: BOB,
  orgExternalId: null,
  kind: "person",
  name: "bob",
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
};

const message = (id: ExternalId = MESSAGE): ChatMessage => ({
  conversationId: CONVERSATION,
  id,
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
});

const json = <A, I>(schema: Schema.Schema<A, I>, value: A) =>
  HttpServerResponse.unsafeJson(Schema.encodeSync(schema)(value));

const commentAt = (second: number): ChatMessage =>
  message(ExternalId.make(`1720000${second}.000100`));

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

const dashboard =
  (fields: readonly TaskField[] = [], values: Task["values"] = {}): Answer =>
  ({ method, url }: Seen) => {
    if (method === "GET" && url.includes(`${ITEM_PATH}/comments`)) {
      return json(TaskComments, commentPage(url));
    }
    if (method === "GET" && url.endsWith(`/lists/${LIST}`)) {
      return json(TaskSource, list(fields, values));
    }
    if (method === "GET" && url.includes("/replies")) {
      return json(ThreadPage, {
        root: message(),
        replies: [],
        members: [bob],
      });
    }
    if (method === "GET" && url.endsWith(`/conversations/${CONVERSATION}`)) {
      return json(ConversationDetail, {
        conversation,
        memberCount: 3,
        createdBy: null,
        createdAt: null,
      });
    }
    if (
      (method === "PATCH" && url.endsWith(ITEM_PATH)) ||
      (method === "PUT" && url.endsWith(`${ITEM_PATH}/agent`))
    ) {
      return json(Task, task);
    }
    if (method === "POST" && url.endsWith("/comments")) {
      return json(ChatMessage, message());
    }
    if (
      method === "POST" &&
      url.endsWith(`/conversations/${CONVERSATION}/messages`)
    ) {
      return HttpServerResponse.setStatus(json(ChatMessage, message()), 201);
    }
    if (method === "PUT" && url.endsWith("/v1/chat/drafts")) {
      return json(ChatDraft, {
        conversationId: CONVERSATION,
        threadRootId: null,
        content: { blocks: [] },
        files: [],
        source: "avazal",
        updatedAt: new Date(0),
      });
    }
    return HttpServerResponse.empty({ status: 204 });
  };

const call = (
  tool: string,
  input: Readonly<Record<string, unknown>>,
  fields: readonly TaskField[] = [],
  member: Member = person
) => callAs(dashboard(fields), tool, input, member);

const agent = (...scopes: readonly AgentScope[]): Member => ({
  ...person,
  agent: {
    agentId: AgentId.make("agent_1"),
    credential: "api_key",
    name: "Key",
    scopes: scopes as [AgentScope, ...AgentScope[]],
  },
});

const done = field("Col0Done", "done", { _tag: "Checkbox" });
const assignee = field("Col0Who", "assignee", { _tag: "Person", multi: true });
const appliedUpdates = (seen: readonly Seen[]) =>
  seen.flatMap(({ method, body }) =>
    method === "AMBIENT" ? (body as TaskUpdateInput).updates : []
  );
const methodsAndUrls = (seen: readonly Seen[]) =>
  seen.map(({ method, url }) => [method, url]);

describe("tasks_update done", () => {
  test("ticks the list's done checkbox", async () => {
    const { result, seen } = await call(
      "tasks_update",
      { id: TASK_ID, done: true },
      [done]
    );

    expect(result.status).toBe(200);
    expect(writes(seen)).toEqual([
      {
        method: "AMBIENT",
        url: "tasks_update",
        body: {
          conversationId: CONVERSATION,
          listId: LIST,
          itemId: ITEM,
          updates: [
            {
              fieldId: "Col0Done",
              value: { _tag: "Checkbox", checked: true },
            },
          ],
        },
      },
    ]);
  });

  test("done false unticks it", async () => {
    const { seen } = await call("tasks_update", { id: TASK_ID, done: false }, [
      done,
    ]);

    expect(appliedUpdates(seen)).toMatchObject([
      { value: { _tag: "Checkbox", checked: false } },
    ]);
  });

  test("a list without a done checkbox or status is rejected without writing", async () => {
    const { result, seen } = await call(
      "tasks_update",
      { id: TASK_ID, done: true },
      [assignee]
    );

    expect(result.status).toBeGreaterThanOrEqual(400);
    expect(JSON.parse(result.body)).toMatchObject({ _tag: "Unsupported" });
    expect(writes(seen)).toEqual([]);
  });

  test("the task comes back with its id and url", async () => {
    const { result } = await call("tasks_update", { id: TASK_ID, done: true }, [
      done,
    ]);

    expect(JSON.parse(result.body)).toMatchObject({
      id: TASK_ID,
      url: objectUrl(`tsk_${LIST}.${ITEM}`),
      source: "slack",
      undo: { tool: "tasks_update", ref: "arcp_update" },
    });
  });
});

describe("tasks_update status on a list with a Status column", () => {
  const status = field("Col0Status", "status", {
    _tag: "Choice",
    variant: "select",
    multi: false,
    options: [
      {
        id: ChoiceOptionId.make("OptTodo"),
        label: "To do",
        color: null,
        group: "todo",
      },
      {
        id: ChoiceOptionId.make("OptDoing"),
        label: "In progress",
        color: null,
        group: "doing",
      },
      {
        id: ChoiceOptionId.make("OptBlocked"),
        label: "Blocked",
        color: null,
        group: null,
      },
      {
        id: ChoiceOptionId.make("OptDone"),
        label: "Done",
        color: null,
        group: "done",
      },
    ],
  });

  test("done writes only the authoritative checkbox on a mixed list", async () => {
    const { result, seen } = await call(
      "tasks_update",
      { id: TASK_ID, done: true },
      [status, done, assignee]
    );

    expect(result.status).toBe(200);
    expect(appliedUpdates(seen)).toEqual([
      { fieldId: done.id, value: { _tag: "Checkbox", checked: true } },
    ]);
  });

  test("a read-only completion checkbox blocks done without writing native status", async () => {
    const { result, seen } = await call(
      "tasks_update",
      { id: TASK_ID, done: true },
      [status, { ...done, editable: false }, assignee]
    );

    expect(result.status).toBe(422);
    expect(JSON.parse(result.body)).toMatchObject({ _tag: "Unsupported" });
    expect(result.body).toContain("no writable completion checkbox");
    expect(writes(seen)).toEqual([]);
  });

  test("sets any of the list's own options by name and touches nothing else", async () => {
    const { result, seen } = await call(
      "tasks_update",
      { id: TASK_ID, status: "blocked" },
      [status, assignee]
    );

    expect(result.status).toBe(200);
    expect(appliedUpdates(seen)).toEqual([
      {
        fieldId: "Col0Status",
        value: { _tag: "Choices", ids: ["OptBlocked"] },
      },
    ]);
  });

  test("an option the list doesn't have is rejected without writing", async () => {
    const { result, seen } = await call(
      "tasks_update",
      { id: TASK_ID, status: "Shipping" },
      [status]
    );

    expect(result.status).toBeGreaterThanOrEqual(400);
    expect(result.body).toContain("In progress");
    expect(writes(seen)).toEqual([]);
  });

  test("done picks the option in the done group, and not done the to do one", async () => {
    const ticked = await call("tasks_update", { id: TASK_ID, done: true }, [
      status,
    ]);
    const unticked = await call("tasks_update", { id: TASK_ID, done: false }, [
      status,
    ]);

    expect(appliedUpdates(ticked.seen)).toEqual([
      { fieldId: "Col0Status", value: { _tag: "Choices", ids: ["OptDone"] } },
    ]);
    expect(appliedUpdates(unticked.seen)).toEqual([
      { fieldId: "Col0Status", value: { _tag: "Choices", ids: ["OptTodo"] } },
    ]);
  });

  describe("as a trigger run pinned to the move its message implies", () => {
    const keyed = agent("tasks:write");
    const run = (move: ItemMove): Member => ({
      ...keyed,
      agent: keyed.agent && {
        ...keyed.agent,
        run: {
          runId: AgentRunId.make("arun_todo"),
          organizationId: OrganizationId.make(person.organizationId),
          place: {},
          tools: ["tasks_update"],
          preapproved: ["tasks_update"],
          places: [{ task: TASK_ID, inputs: ["id", "status", "done"], move }],
          reads: [],
        },
      },
    });
    const now = (option: string) => ({
      Col0Status: { _tag: "Choices" as const, ids: [option] },
    });
    const asRun = (
      move: ItemMove,
      input: Readonly<Record<string, unknown>>,
      current = "OptTodo"
    ) =>
      callAs(
        dashboard([status], now(current)),
        "tasks_update",
        { id: TASK_ID, ...input },
        run(move)
      );

    test("TD-01 a message that says it is NOT fixed can't move Blocked to Done", async () => {
      const { result, seen } = await asRun(
        "none",
        { status: "Done" },
        "OptBlocked"
      );

      expect(result.status).toBe(403);
      expect(result.body).toContain("Leave its status as it is");
      expect(writes(seen)).toEqual([]);
    });

    test("TD-02 a done message moves the task to done, never somewhere else", async () => {
      const finished = await asRun("done", { done: true });
      const sideways = await asRun("done", { status: "In progress" });

      expect(finished.result.status).toBe(200);
      expect(appliedUpdates(finished.seen)).toEqual([
        { fieldId: "Col0Status", value: { _tag: "Choices", ids: ["OptDone"] } },
      ]);
      expect(sideways.result.status).toBe(403);
      expect(writes(sideways.seen)).toEqual([]);
    });

    test("TD-03 a reopen moves a done task back to open, and can't keep it done", async () => {
      const reopened = await asRun("reopen", { status: "To do" }, "OptDone");
      const kept = await asRun("reopen", { status: "Done" }, "OptDone");
      const closed = await asRun("reopen", { status: "Done" }, "OptDoing");

      expect(reopened.result.status).toBe(200);
      expect(kept.result.status).toBe(200);
      expect(closed.result.status).toBe(403);
    });

    test("TD-04 a blocked message can set a status labelled Blocked but not Done", async () => {
      const blocked = await asRun("blocked", { status: "Blocked" });
      const done = await asRun("blocked", { status: "Done" });

      expect(blocked.result.status).toBe(200);
      expect(done.result.status).toBe(403);
    });
  });
});

describe("tasks_update assignees", () => {
  test("sets the assignee field to the given people", async () => {
    const { seen } = await call(
      "tasks_update",
      { id: TASK_ID, assignees: [`${WORKSPACE}@${BOB}`] },
      [done, assignee]
    );

    expect(appliedUpdates(seen)).toEqual([
      { fieldId: "Col0Who", value: { _tag: "People", ids: [BOB] } },
    ]);
  });

  test("no one clears it", async () => {
    const { seen } = await call(
      "tasks_update",
      { id: TASK_ID, assignees: [] },
      [assignee]
    );

    expect(appliedUpdates(seen)).toEqual([
      { fieldId: "Col0Who", value: { _tag: "Empty" } },
    ]);
  });
});

describe("comments_list", () => {
  test("pages through every comment across Slack's pages, oldest first in each", async () => {
    const ids: string[] = [];
    let cursor: string | null | undefined;
    do {
      const { result } = await call("comments_list", {
        target: TASK_ID,
        limit: 2,
        ...(cursor === undefined ? {} : { cursor }),
      });
      const page = JSON.parse(result.body) as {
        items: { id: string; url: string | null; markdown: string }[];
        nextCursor: string | null;
      };
      ids.push(...page.items.map(({ id }) => id));
      cursor = page.nextCursor;
    } while (cursor !== null);

    expect(ids.toSorted()).toEqual(
      [1, 2, 3, 4].map((second) => commentAt(second).id).toSorted()
    );
    expect(ids).toHaveLength(4);
  });
});

describe("tasks_update on the Agent field", () => {
  const agentField = field("avz:agent", null, { _tag: "Agent" });
  const asAgent = agent("tasks:write");
  const claims = (seen: readonly Seen[]) =>
    writes(seen).filter(({ url }) => url.includes("/agent"));

  test('"me" claims the task through the item\'s agent route', async () => {
    const { result, seen } = await call(
      "tasks_update",
      { id: TASK_ID, fields: { "avz:agent": "me" } },
      [agentField],
      asAgent
    );

    expect(result.status).toBe(200);
    expect(writes(seen)).toEqual([
      {
        method: "PUT",
        url: expect.stringContaining(`${ITEM_PATH}/agent`),
        body: { agent: "me", target: null },
      },
    ]);
  });

  test("null ends the caller's own claim", async () => {
    const { seen } = await call(
      "tasks_update",
      { id: TASK_ID, fields: { "avz:agent": null } },
      [agentField],
      asAgent
    );

    expect(claims(seen)).toEqual([
      {
        method: "PUT",
        url: expect.stringContaining(`${ITEM_PATH}/agent`),
        body: { agent: null, target: null },
      },
    ]);
  });

  test('"me" on any other field is rejected without writing', async () => {
    const { result, seen } = await call(
      "tasks_update",
      { id: TASK_ID, fields: { Col0Done: "me" } },
      [agentField, done],
      asAgent
    );

    expect(result.status).toBe(422);
    expect(JSON.parse(result.body)).toMatchObject({ _tag: "Unsupported" });
    expect(writes(seen)).toEqual([]);
  });

  test("an agent's other writes on the task renew its claim, a person's don't", async () => {
    const byAgent = await call(
      "tasks_update",
      { id: TASK_ID, done: true },
      [agentField, done],
      asAgent
    );
    const byPerson = await call("tasks_update", { id: TASK_ID, done: true }, [
      agentField,
      done,
    ]);
    const commented = await call(
      "comments_create",
      { target: TASK_ID, text: "Halfway" },
      [agentField],
      asAgent
    );

    expect(methodsAndUrls(claims(byAgent.seen))).toEqual([
      ["POST", expect.stringContaining(`${ITEM_PATH}/agent/heartbeat`)],
    ]);
    expect(claims(byPerson.seen)).toEqual([]);
    expect(methodsAndUrls(claims(commented.seen))).toEqual([
      ["POST", expect.stringContaining(`${ITEM_PATH}/agent/heartbeat`)],
    ]);
  });
});

describe("chat writes reach the dashboard route the app uses", () => {
  test("comments_create on a task posts plain text as rich text", async () => {
    const { result, seen } = await call("comments_create", {
      target: TASK_ID,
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

  test("reactions_delete removes the reaction", async () => {
    const { seen } = await call("reactions_delete", {
      target: MESSAGE_ID,
      emoji: "eyes",
    });

    expect(methodsAndUrls(seen)).toEqual([
      [
        "DELETE",
        expect.stringContaining(
          `/conversations/${CONVERSATION}/messages/${MESSAGE}/reactions/eyes`
        ),
      ],
    ]);
  });

  test("reactions_create needs a chat message id", async () => {
    const { result, seen } = await call("reactions_create", {
      target: TASK_ID,
      emoji: "eyes",
    });

    expect(JSON.parse(result.body)).toMatchObject({ _tag: "Unsupported" });
    expect(seen).toEqual([]);
  });

  test("messages_update read false marks unread from the message and returns it with its url", async () => {
    const { result, seen } = await call("messages_update", {
      id: MESSAGE_ID,
      read: false,
    });

    expect(writes(seen)).toEqual([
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
    expect(JSON.parse(result.body)).toMatchObject({
      id: MESSAGE_ID,
      url: objectUrl(CONVERSATION, MESSAGE),
    });
  });

  test("conversations_update joined acts on the channel and returns it with its url", async () => {
    const { result, seen } = await call("conversations_update", {
      id: CONVERSATION,
      joined: true,
    });

    expect(methodsAndUrls(writes(seen))).toEqual([
      ["POST", expect.stringContaining(`/conversations/${CONVERSATION}/join`)],
    ]);
    expect(JSON.parse(result.body)).toMatchObject({
      id: CONVERSATION,
      url: objectUrl(CONVERSATION),
      title: "general",
    });
  });

  test("messages_update saved keeps the message for later as an Avazal save", async () => {
    const { seen } = await call("messages_update", {
      id: MESSAGE_ID,
      saved: {},
    });

    expect(writes(seen)[0]?.body).toEqual({
      conversationId: CONVERSATION,
      messageId: MESSAGE,
      source: "avazal",
    });
  });

  test("messages_update pinned pins the message", async () => {
    const { seen } = await call("messages_update", {
      id: MESSAGE_ID,
      pinned: true,
    });

    expect(methodsAndUrls(writes(seen))).toEqual([
      [
        "PUT",
        expect.stringContaining(
          `/conversations/${CONVERSATION}/messages/${MESSAGE}/pin`
        ),
      ],
    ]);
  });

  test("comments_create anchors a new canvas thread on the passage's text", async () => {
    const { seen } = await call("comments_create", {
      target: LIST_ID,
      anchor: "Launch plan",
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

  test("comments_create with a thread replies into it like a list comment", async () => {
    const { result, seen } = await call("comments_create", {
      target: LIST_ID,
      thread: ITEM,
      text: "Yes",
    });

    expect(result.status).toBe(200);
    expect(methodsAndUrls(seen)).toEqual([
      ["POST", expect.stringContaining(`${ITEM_PATH}/comments`)],
    ]);
  });

  test("a task takes neither anchor nor thread", async () => {
    const { result, seen } = await call("comments_create", {
      target: TASK_ID,
      anchor: "Launch plan",
      text: "Hi",
    });

    expect(JSON.parse(result.body)).toMatchObject({ _tag: "Unsupported" });
    expect(seen).toEqual([]);
  });

  test("people_get reads the member's profile in the workspace", async () => {
    const { seen } = await call("people_get", { id: `${WORKSPACE}@${BOB}` });

    expect(seen[0]?.url).toContain(`/workspaces/${WORKSPACE}/members/${BOB}`);
  });
});

describe("messages_create", () => {
  const posted = { conversation: CONVERSATION, text: "Shipped" };

  test("posts to the conversation and returns the message with its url", async () => {
    const { result, seen } = await call("messages_create", posted);

    expect(methodsAndUrls(seen)).toEqual([
      [
        "POST",
        expect.stringContaining(`/conversations/${CONVERSATION}/messages`),
      ],
    ]);
    expect(JSON.parse(result.body)).toMatchObject({
      id: MESSAGE_ID,
      url: objectUrl(CONVERSATION, MESSAGE),
      state: "sent",
    });
  });

  test("a key without messages:send can save a draft but not post", async () => {
    const drafter = agent("messages:write");
    const draft = await call(
      "messages_create",
      { ...posted, draft: true },
      [],
      drafter
    );
    const post = await call("messages_create", posted, [], drafter);

    expect(draft.result.status).toBe(200);
    expect(JSON.parse(draft.result.body)).toMatchObject({ state: "draft" });
    expect(post.result.status).toBeGreaterThanOrEqual(400);
    expect(JSON.parse(post.result.body)).toMatchObject({
      _tag: "ScopeRequired",
      scope: "messages:send",
    });
    expect(post.seen).toEqual([]);
  });

  test("a key with messages:send posts", async () => {
    const { result } = await call(
      "messages_create",
      posted,
      [],
      agent("messages:write", "messages:send")
    );

    expect(result.status).toBe(200);
  });

  test("reacting needs messages:write", async () => {
    const reaction = { target: MESSAGE_ID, emoji: "eyes" };
    const reader = await call(
      "reactions_create",
      reaction,
      [],
      agent("messages:read")
    );
    const writer = await call(
      "reactions_create",
      reaction,
      [],
      agent("messages:write")
    );

    expect(JSON.parse(reader.result.body)).toMatchObject({
      _tag: "ScopeRequired",
      scope: "messages:write",
    });
    expect(reader.seen).toEqual([]);
    expect(writer.seen).toHaveLength(1);
  });
});
