import { expect } from "bun:test";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { AGENT_KEYS_PATH } from "@avazal/schema/agents/agent-keys";
import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import type { PublicComment } from "@avazal/schema/public/comments";
import { MCP_PATH } from "@avazal/schema/public/endpoints";
import type { PublicList } from "@avazal/schema/public/lists";
import type { PublicTask } from "@avazal/schema/public/tasks";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import type { ApiCall } from "../api-client";
import { ChatApiHarness } from "../chat/chat-read-harness";
import { connectWithChannel, json, SLACK } from "../chat/chat-write-harness";

const NOTE = "Include completed and open items.";
const EVIDENCE =
  "Reconciled via https://github.com/example/launch/pull/42 (merged). CSV exports open and completed items; export regression tests passed.";

const mint = (call: ApiCall, ...scopes: readonly AgentScope[]) =>
  Effect.map(
    call(AGENT_KEYS_PATH, json("POST", { name: scopes.join(" "), scopes })),
    ({ status, body }) => {
      expect(status).toBe(201);
      return body.secret as string;
    }
  );

const mcp = (call: ApiCall, secret: string) => (name: string, args: object) =>
  Effect.map(
    call(MCP_PATH, {
      ...json("POST", {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      }),
      headers: {
        accept: "application/json, text/event-stream",
        authorization: `Bearer ${secret}`,
      },
    }),
    ({ status, body }) => {
      expect(status).toBe(200);
      return body;
    }
  );

const output =
  (tool: ReturnType<typeof mcp>) =>
  <A>(name: string, args: object) =>
    Effect.map(tool(name, args), ({ result, error }) => {
      expect(error).toBeUndefined();
      expect(result.isError ?? false).toBe(false);
      return JSON.parse(result.content[0].text) as A;
    });

it.live(ChatApiHarness, 60_000)("Todo evidence over remote MCP", (it) => {
  it.effect("completes a Slack Todo and separately appends evidence", () =>
    Effect.gen(function* () {
      const slack = yield* SlackFake;
      const { call, conversationId } =
        yield* connectWithChannel("todo-evidence");
      const list = yield* slack.surfaces.addList({
        title: "Launch",
        user: SLACK.bob,
        schema: [
          { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
          { id: "Col1", name: "Done", type: "todo_completed" },
          { id: "Col2", name: "Assignee", type: "todo_assignee" },
          {
            id: "Col3",
            name: "Status",
            type: "select",
            options: {
              choices: [
                { value: "OptTodo", label: "To do" },
                { value: "OptDone", label: "Done" },
              ],
            },
          },
        ],
        items: [
          {
            fields: {
              Col0: { text: "Export the launch checklist" },
              Col2: { user: [SLACK.bob] },
              Col3: { select: ["OptTodo"] },
            },
            comments: [{ user: SLACK.bob, text: NOTE }],
          },
        ],
      });
      const [item] = list.itemIds;
      const id = `${conversationId}/${list.id}/${item}`;
      const write = yield* mint(call, "tasks:read", "tasks:write");
      const read = yield* mint(call, "tasks:read");
      const tool = output(mcp(call, write));
      const readTask = tool<PublicTask>("read", { type: "task", id });
      const todo = yield* readTask;
      expect(todo).toMatchObject({
        id,
        done: false,
        status: "To do",
        assignees: [
          expect.objectContaining({ id: expect.stringContaining(SLACK.bob) }),
        ],
      });
      const fields = yield* tool<PublicList>("read", {
        type: "list",
        id: todo.list,
      });
      expect(fields.fields).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ role: "done", editable: true }),
          expect.objectContaining({ role: "status", editable: true }),
        ])
      );

      yield* tool("task", { action: "update", id, done: true });
      const unchanged = {
        id,
        title: todo.title,
        status: todo.status,
        assignees: todo.assignees,
        description: todo.description,
        work: todo.work,
        done: true,
      };
      expect(yield* readTask).toMatchObject(unchanged);
      const create = { action: "create", target: id, text: EVIDENCE };
      const denied = yield* mcp(call, read)("comment", create);
      expect(denied.error !== undefined || denied.result?.isError).toBe(true);
      expect(yield* readTask).toMatchObject(unchanged);
      const readComments = output(mcp(call, read))<{
        items: readonly PublicComment[];
      }>("read", { type: "comments", id });
      expect(
        (yield* readComments).items.map(({ markdown }) => markdown)
      ).toEqual([NOTE]);

      const saved = yield* tool<PublicComment>("comment", create);
      expect(saved).toMatchObject({
        id: expect.any(String),
        markdown: EVIDENCE,
        source: "slack",
        thread: null,
      });
      expect((yield* readComments).items).toEqual([
        expect.objectContaining({ markdown: NOTE }),
        expect.objectContaining({ id: saved.id, markdown: EVIDENCE }),
      ]);
      expect(yield* readTask).toMatchObject(unchanged);
    }).pipe(Effect.scoped)
  );
});
