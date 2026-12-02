import { expect } from "bun:test";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import {
  AGENT_CHOICES_PATH,
  CONNECTIONS_PATH,
} from "@avazal/schema/agents/connections/connections-api";
import { RUNS_PATH } from "@avazal/schema/agents/runs/runs-api";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ChatApiHarness } from "./chat-read-harness";
import { connectWithChannel, json, SLACK } from "./chat-write-harness";

const RUN_ID = /^arun_/u;

const projects = [
  { id: "project", name: "Project" },
  { id: "other", name: "Other project" },
];

const captain = (projectId: string) => ({
  id: "lander",
  projectId,
  name: "Lander",
  avatar: { kind: "emoji", value: "🦫", background: "#333333" },
  status: "idle",
  archived: false,
});

const capy = Effect.acquireRelease(
  Effect.sync(() => {
    const previous = process.env.CAPY_API_URL;
    const messages: Record<string, unknown>[] = [];
    const behavior = { failLaunch: false };
    const threads = new Map<string, Record<string, unknown>>();
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      async fetch(request) {
        const path = new URL(request.url).pathname;
        if (path === "/projects") {
          return Response.json({ items: projects });
        }
        if (path === "/captains") {
          return Response.json({
            items: projects.map(({ id }) => captain(id)),
            cursor: null,
          });
        }
        if (path === "/users") {
          return Response.json({
            items: [{ id: "owner", email: "handoff@acme.test" }],
          });
        }
        if (path === "/threads" && request.method === "POST") {
          const body = (await request.json()) as Record<string, unknown>;
          messages.push(body);
          if (behavior.failLaunch) {
            return Response.json(
              { message: "Capy did not confirm the launch." },
              { status: 503 }
            );
          }
          const id = `thread_${messages.length}`;
          const thread = {
            id,
            projectId: body.projectId,
            authorId: "owner",
            status: "working",
          };
          threads.set(id, thread);
          return Response.json(thread);
        }
        return Response.json(threads.get(path.split("/").at(-1) ?? "") ?? null);
      },
    });
    process.env.CAPY_API_URL = server.url.origin;
    return { behavior, messages, previous, server };
  }),
  ({ previous, server }) =>
    Effect.promise(async () => {
      if (previous === undefined) {
        delete process.env.CAPY_API_URL;
      } else {
        process.env.CAPY_API_URL = previous;
      }
      await server.stop(true);
    })
);

it.live(ChatApiHarness, 180_000)("Todo captain handoff", (it) => {
  it.effect(
    "assigns silently, delivers inform once to the matching session, and starts one linked run",
    () =>
      Effect.gen(function* () {
        const { behavior, messages } = yield* capy;
        const slack = yield* SlackFake;
        const { call, conversationId } = yield* connectWithChannel("handoff");
        const list = yield* slack.surfaces.addList({
          title: "Launch",
          user: SLACK.bob,
          schema: [
            { id: "Col0", name: "Item", type: "text", is_primary_column: true },
          ],
          items: [{ fields: { Col0: { text: "Rate card" } } }],
        });
        const [item] = list.itemIds;
        const path = `/v1/chat/conversations/${conversationId}/lists/${list.id}`;
        const agentPath = `${path}/items/${item}/agent`;
        const created = yield* call(
          `${path}/fields`,
          json("POST", { name: "Agent", kind: "agent" })
        );
        expect(created.status).toBe(201);
        const fieldId: string = created.body.id;
        const connected = yield* call(
          CONNECTIONS_PATH,
          json("POST", {
            _tag: "PasteKey",
            key: "capy_test_handoff",
            shared: false,
          })
        );
        expect(connected.status).toBe(201);
        const choices = yield* call(AGENT_CHOICES_PATH, json("GET"));
        expect(choices.status).toBe(200);
        const choice = choices.body.find(
          (entry: { target?: { id: string } }) => entry.target?.id === "project"
        );
        expect(choice.modes).toEqual(["assign", "inform", "start"]);
        const pick = (mode: string) =>
          call(
            agentPath,
            json("PUT", { mode, agent: choice.agent, target: choice.target })
          );
        const claim = (result: {
          body: { values: Record<string, { claim: unknown }> };
        }) => result.body.values[fieldId]?.claim;
        const start = (targetId: string) =>
          call(
            RUNS_PATH,
            json("POST", {
              connectionId: connected.body.id,
              captainId: "lander",
              targetId,
              prompt: "Look through the project.",
              source: { _tag: "Direct" },
              bound: false,
            })
          );
        const read = () =>
          Effect.map(call(path, json("GET")), (result) =>
            claim({ body: result.body.tasks[0] })
          );
        const todoLink = `/o/tsk_${list.id}.${item}`;
        const assigned = yield* pick("assign");
        expect(assigned.status).toBe(200);
        expect(claim(assigned)).toMatchObject({ mode: "assign", runId: null });
        const informed = yield* pick("inform");
        expect(informed.status).toBe(200);
        expect(claim(informed)).toMatchObject({ mode: "inform", runId: null });
        expect(claim(informed)).not.toHaveProperty("informedAt");
        expect(messages).toHaveLength(0);

        expect((yield* start("other")).status).toBe(201);
        expect(messages[0]?.message).not.toContain(todoLink);
        expect((yield* start("project")).status).toBe(201);
        expect(messages[1]?.message).toContain(todoLink);
        expect(yield* read()).toHaveProperty("informedAt");
        expect((yield* start("project")).status).toBe(201);
        expect(messages[2]?.message).not.toContain(todoLink);

        const started = yield* pick("start");
        expect(started.status).toBe(200);
        expect(claim(started)).toMatchObject({
          mode: "start",
          runId: expect.stringMatching(RUN_ID),
        });
        expect(messages[3]).toMatchObject({
          projectId: "project",
          captainId: "lander",
          message: expect.stringContaining(todoLink),
        });
        const repeated = yield* pick("start");
        expect(repeated.status).toBe(200);
        expect(claim(repeated)).toEqual(claim(started));
        expect(messages).toHaveLength(4);

        expect((yield* pick("assign")).status).toBe(200);
        behavior.failLaunch = true;
        const failed = yield* pick("start");
        expect(failed.status).toBeGreaterThanOrEqual(400);
        expect(yield* read()).toMatchObject({
          mode: "start",
          state: "failed",
          runId: expect.stringMatching(RUN_ID),
        });
        expect((yield* pick("start")).status).toBeGreaterThanOrEqual(400);
        expect(messages).toHaveLength(5);
      }).pipe(Effect.scoped)
  );
});
