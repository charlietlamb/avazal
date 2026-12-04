import { expect } from "bun:test";
import { Auth } from "@avazal/auth";
import { ChatSync } from "@avazal/chat-sync/services/chat-sync";
import { Database } from "@avazal/db/client";
import { agentRun, chatAccount, workItemAgentClaim } from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import {
  AGENT_CHOICES_PATH,
  CONNECTIONS_PATH,
} from "@avazal/schema/agents/connections/connections-api";
import { RUNS_PATH } from "@avazal/schema/agents/runs/runs-api";
import { toAccountId } from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { eq, isNull } from "drizzle-orm";
import { Effect } from "effect";
import { ChatApiHarness, signedIn } from "./chat-read-harness";
import {
  connectWithChannel,
  json,
  linkSlack,
  SLACK,
} from "./chat-write-harness";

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

const TEAMMATE = { id: "U0HANDOFFMATE", email: "handoffmate@acme.test" };

const joinOrganization = (organizationId: string) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const teammate = yield* signedIn("handoffmate");
    yield* Effect.promise(() =>
      auth.api.addMember({
        body: { organizationId, userId: teammate.owner.userId, role: "member" },
      })
    );
    yield* Effect.promise(() =>
      teammate.session.post("/api/auth/organization/set-active", {
        organizationId,
      })
    );
    return teammate;
  });

const capy = Effect.acquireRelease(
  Effect.sync(() => {
    const previous = process.env.CAPY_API_URL;
    const messages: Record<string, unknown>[] = [];
    const behavior = {
      createStatus: 201,
      verifyStatus: 200,
      captainAvailable: true,
    };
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
            items: behavior.captainAvailable
              ? projects.map(({ id }) => captain(id))
              : [],
            cursor: null,
          });
        }
        if (path === "/users") {
          return Response.json({
            items: [
              { id: "owner", email: "handoff@acme.test" },
              { id: "solo", email: "handoff-solo@acme.test" },
              { id: "teammate", email: TEAMMATE.email },
            ],
          });
        }
        if (path === "/threads" && request.method === "GET") {
          const listed = (id: string, title: string) => ({
            id,
            authorId: "solo",
            title,
            archived: false,
            updatedAt: new Date().toISOString(),
          });
          return Response.json({
            items:
              new URL(request.url).searchParams.get("projectId") === "project"
                ? [listed("lander", "Lander"), listed("jam_docs", "Docs pass")]
                : [],
          });
        }
        if (path === "/threads" && request.method === "POST") {
          const body = (await request.json()) as Record<string, unknown>;
          messages.push(body);
          if (behavior.createStatus !== 201) {
            return Response.json(
              { message: "Capy did not confirm the launch." },
              { status: behavior.createStatus }
            );
          }
          const id = `thread_${messages.length}`;
          const thread = {
            id,
            projectId: body.projectId,
            authorId: body.authorId,
            status: "working",
            visibility: body.visibility ?? "crew",
          };
          threads.set(id, thread);
          return Response.json(thread);
        }
        return Response.json(
          threads.get(path.split("/").at(-1) ?? "") ?? null,
          {
            status: behavior.verifyStatus,
          }
        );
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

const statusOf = (result: { body: { values: Record<string, unknown> } }) =>
  result.body.values.Col1;

interface Listed {
  readonly id: string;
  readonly values: Record<string, { claim: unknown }>;
}

const taskIn = (result: { body: { tasks: readonly Listed[] } }, id: string) =>
  result.body.tasks.find((task) => task.id === id) ?? { values: {} };

const choicesOf = (id: string) => ({ _tag: "Choices", ids: [id] });

interface Choice {
  readonly agent: { readonly _tag: string };
  readonly modes: readonly string[];
  readonly target: { readonly id: string; readonly label: string } | null;
  readonly thread?: {
    readonly id: string;
    readonly state: string;
    readonly title: string;
  };
}

const handoffList = (name: string) =>
  Effect.gen(function* () {
    const slack = yield* SlackFake;
    const connection = yield* connectWithChannel(name);
    const { call, conversationId } = connection;
    const list = yield* slack.surfaces.addList({
      title: "Launch",
      user: SLACK.bob,
      schema: [
        { id: "Col0", name: "Item", type: "text", is_primary_column: true },
        {
          id: "Col1",
          name: "Status",
          type: "select",
          options: {
            choices: [
              { value: "OptTodo", label: "Not started" },
              { value: "OptDoing", label: "In progress" },
              { value: "OptDone", label: "Done" },
            ],
          },
        },
      ],
      items: ["Rate card", "Pricing page", "Changelog"].map((text) => ({
        fields: { Col0: { text }, Col1: { select: ["OptTodo"] } },
      })),
    });
    const [item, second, third] = list.itemIds;
    const path = `/v1/chat/conversations/${conversationId}/lists/${list.id}`;
    const created = yield* call(
      `${path}/fields`,
      json("POST", { name: "Agent", kind: "agent" })
    );
    expect(created.status).toBe(201);
    const connected = yield* call(
      CONNECTIONS_PATH,
      json("POST", { _tag: "PasteKey", key: `capy_test_${name}`, shared: true })
    );
    expect(connected.status).toBe(201);
    const choices = () =>
      Effect.map(
        call(AGENT_CHOICES_PATH, json("GET")),
        (result) => result.body as readonly Choice[]
      );
    return {
      ...connection,
      slack,
      list,
      item,
      path,
      agentPath: `${path}/items/${item}/agent`,
      secondPath: `${path}/items/${second}/agent`,
      thirdPath: `${path}/items/${third}/agent`,
      fieldId: created.body.id as string,
      connectionId: connected.body.id as string,
      choices,
    };
  });

it.live(ChatApiHarness, 180_000)("Todo captain handoff", (it) => {
  it.effect(
    "assigns silently, delivers inform once to the matching session, and starts one linked run",
    () =>
      Effect.gen(function* () {
        const { behavior, messages } = yield* capy;
        const {
          slack,
          call,
          conversationId,
          organizationId,
          workspaceId,
          channel,
          list,
          item,
          path,
          agentPath,
          fieldId,
          connectionId,
          choices,
        } = yield* handoffList("handoff");
        const teammate = yield* joinOrganization(organizationId);
        const choice = (yield* choices()).find(
          (entry) =>
            entry.agent._tag === "Captain" &&
            entry.thread === undefined &&
            entry.target?.id === "project"
        );
        expect(choice?.modes).toEqual(["assign", "inform", "start"]);
        const pick = (mode: string, submit = call, instructions?: string) =>
          submit(
            agentPath,
            json("PUT", {
              mode,
              instructions,
              agent: choice?.agent,
              target: choice?.target,
            })
          );
        const claim = (result: {
          body: { values: Record<string, { claim: unknown }> };
        }) => result.body.values[fieldId]?.claim;
        const start = (targetId: string, launch = call) =>
          launch(
            RUNS_PATH,
            json("POST", {
              connectionId,
              captainId: "lander",
              targetId,
              prompt: "Look through the project.",
              source: { _tag: "Direct" },
              bound: false,
            })
          );
        const read = () =>
          Effect.map(call(path, json("GET")), (result) =>
            claim({ body: taskIn(result, item) })
          );
        const todoLink = `/o/tsk_${list.id}.${item}`;
        const todoId = `Todo ID: ${conversationId}/${list.id}/${item}`;
        const assigned = yield* pick("assign");
        expect(assigned.status).toBe(200);
        expect(claim(assigned)).toMatchObject({ mode: "assign", runId: null });
        expect(statusOf(assigned)).toEqual(choicesOf("OptTodo"));
        const informed = yield* pick("inform");
        expect(informed.status).toBe(200);
        expect(statusOf(informed)).toEqual(choicesOf("OptTodo"));
        expect(informed.body.id).toBe(item);
        expect(claim(informed)).toMatchObject({ mode: "inform", runId: null });
        expect(claim(informed)).not.toHaveProperty("informedAt");
        expect(messages).toHaveLength(0);

        behavior.captainAvailable = false;
        const unavailable = yield* pick("start");
        expect(unavailable.status).toBeGreaterThanOrEqual(400);
        expect(unavailable.body.reason).toBe(
          "That captain is not available in the selected project."
        );
        expect(messages).toHaveLength(0);
        expect(yield* read()).toMatchObject({
          mode: "inform",
          informDelivery: "queued",
          runId: null,
        });
        behavior.captainAvailable = true;
        expect((yield* pick("assign")).status).toBe(200);
        expect((yield* pick("inform")).status).toBe(200);

        expect((yield* start("other")).status).toBe(201);
        expect(messages.at(-1)?.message).not.toContain(todoLink);
        expect(yield* read()).toMatchObject({ informDelivery: "queued" });

        yield* slack.addUser({
          ...TEAMMATE,
          name: "handoffmate",
          realName: "Handoff teammate",
        });
        yield* slack.join({ channel, user: TEAMMATE.id });
        yield* slack.consentAs(TEAMMATE.id);
        yield* linkSlack(teammate.session);
        const db = yield* Database;
        const [account] = yield* Effect.promise(() =>
          db
            .select({
              id: chatAccount.id,
              workspaceId: chatAccount.workspaceId,
            })
            .from(chatAccount)
            .where(eq(chatAccount.userId, teammate.owner.userId))
        );
        expect(account?.workspaceId).toBe(workspaceId);
        const sync = yield* ChatSync;
        yield* sync.handle({
          _tag: "ChatWorkspaceSync",
          workspaceId,
          accountId: toAccountId(account?.id),
        });
        expect((yield* teammate.call(path)).status).toBe(200);
        expect((yield* start("project", teammate.call)).status).toBe(201);
        expect(messages.at(-1)).toMatchObject({ authorId: "teammate" });
        expect(messages.at(-1)?.message).not.toContain(todoLink);
        expect(yield* read()).toMatchObject({ informDelivery: "queued" });

        const transferred = yield* pick("inform", teammate.call);
        expect(transferred.status).toBe(200);
        expect(claim(transferred)).toMatchObject({
          informDelivery: "queued",
          via: { id: teammate.owner.userId },
        });
        expect((yield* start("project")).status).toBe(201);
        expect(messages.at(-1)?.message).not.toContain(todoLink);
        expect(yield* read()).toMatchObject({ informDelivery: "queued" });
        expect((yield* start("project", teammate.call)).status).toBe(201);
        expect(messages.at(-1)?.message).toContain(todoLink);
        expect(yield* read()).toMatchObject({ informDelivery: "delivered" });
        const informNote = "Only the November batch.\nNo refunds.";
        expect(
          (yield* pick("assign", call, informNote)).status
        ).toBeGreaterThanOrEqual(400);
        expect((yield* pick("inform", call, informNote)).status).toBe(200);
        expect(yield* read()).toMatchObject({ instructions: informNote });
        const [stored] = yield* Effect.promise(() =>
          db
            .select({ instructions: workItemAgentClaim.instructions })
            .from(workItemAgentClaim)
            .where(isNull(workItemAgentClaim.endedAt))
        );
        expect(
          Buffer.from(stored?.instructions ?? []).toString()
        ).not.toContain("November");

        behavior.createStatus = 422;
        expect((yield* start("project")).status).toBeGreaterThanOrEqual(400);
        expect(messages.at(-1)).toMatchObject({
          authorId: "owner",
          message: expect.stringContaining(todoLink),
        });
        expect(yield* read()).toMatchObject({ informDelivery: "queued" });
        behavior.createStatus = 201;
        expect((yield* start("project")).status).toBe(201);
        expect(messages.at(-1)?.message).toContain(todoLink);
        expect(messages.at(-1)?.message).toContain(todoId);
        expect(messages.at(-1)?.message).toContain(
          "Do not begin work on the Todos listed below."
        );
        expect(messages.at(-1)?.message).toContain(
          "  Only the November batch.\n  No refunds."
        );
        expect(yield* read()).toMatchObject({
          informDelivery: "delivered",
          informedAt: expect.any(String),
        });
        expect((yield* start("project")).status).toBe(201);
        expect(messages.at(-1)?.message).not.toContain(todoLink);

        expect((yield* pick("assign")).status).toBe(200);
        expect((yield* pick("inform")).status).toBe(200);
        behavior.verifyStatus = 403;
        expect((yield* start("project")).status).toBeGreaterThanOrEqual(400);
        expect(messages.at(-1)?.message).toContain(todoLink);
        expect(yield* read()).toMatchObject({ informDelivery: "unconfirmed" });
        behavior.verifyStatus = 200;
        expect((yield* start("project")).status).toBe(201);
        expect(messages.at(-1)?.message).not.toContain(todoLink);

        expect((yield* pick("assign")).status).toBeGreaterThanOrEqual(400);
        expect(yield* read()).toMatchObject({ informDelivery: "unconfirmed" });
        yield* Effect.promise(() =>
          db
            .update(workItemAgentClaim)
            .set({ informedAt: new Date() })
            .where(
              eq(
                workItemAgentClaim.deliveryRunId,
                String(messages.at(-2)?.requestId)
              )
            )
        );
        expect((yield* pick("assign")).status).toBe(200);
        expect((yield* pick("inform")).status).toBe(200);
        expect((yield* pick("assign")).status).toBe(200);
        expect(yield* read()).toMatchObject({ mode: "assign", runId: null });
        expect(yield* read()).not.toHaveProperty("informDelivery");
        expect((yield* start("project")).status).toBe(201);
        expect(messages.at(-1)?.message).not.toContain(todoLink);
        expect((yield* pick("inform")).status).toBe(200);
        const startNote = "Open a draft PR first.";
        const started = yield* pick("start", call, startNote);
        expect(started.status).toBe(200);
        expect(claim(started)).toMatchObject({
          mode: "start",
          runId: expect.stringMatching(RUN_ID),
        });
        expect(statusOf(started)).toEqual(choicesOf("OptDoing"));
        expect(
          statusOf({ body: taskIn(yield* call(path, json("GET")), item) })
        ).toEqual(choicesOf("OptDoing"));
        const runPath = `${RUNS_PATH}/${String(messages.at(-1)?.requestId)}`;
        const linked = yield* call(runPath);
        expect(linked.status).toBe(200);
        expect(linked.body.run).toMatchObject({
          id: messages.at(-1)?.requestId,
          title: "Rate card",
          source: { _tag: "Object", id: `tsk_${list.id}.${item}` },
        });
        expect((yield* teammate.call(runPath)).status).toBe(404);
        const startMessage = messages.at(-1)?.message;
        expect(messages.at(-1)).toMatchObject({
          projectId: "project",
          captainId: "lander",
        });
        expect(String(startMessage).split(todoLink)).toHaveLength(2);
        expect(startMessage).toContain(todoId);
        expect(startMessage).toContain("Check whether it is already complete");
        expect(startMessage).not.toContain("Do not begin work");
        expect(startMessage).toContain(startNote);
        const beforeRepeat = messages.length;
        const repeated = yield* pick("start", call, startNote);
        expect(repeated.status).toBe(200);
        expect(claim(repeated)).toEqual(claim(started));
        expect(messages).toHaveLength(beforeRepeat);
        expect((yield* pick("assign")).status).toBeGreaterThanOrEqual(400);
        expect((yield* pick("inform")).status).toBeGreaterThanOrEqual(400);
        expect(
          (yield* call(agentPath, json("PUT", { agent: null }))).status
        ).toBeGreaterThanOrEqual(400);
        expect(yield* read()).toEqual(claim(started));
        yield* Effect.promise(() =>
          db
            .update(agentRun)
            .set({ state: "done" })
            .where(eq(agentRun.id, String(messages.at(-1)?.requestId)))
        );
        expect((yield* pick("assign")).status).toBe(200);
        behavior.createStatus = 503;
        const failed = yield* pick("start");
        expect(failed.status).toBeGreaterThanOrEqual(400);
        expect(yield* read()).toMatchObject({
          mode: "start",
          state: "failed",
          runId: expect.stringMatching(RUN_ID),
        });
        const failedRun = yield* call(
          `${RUNS_PATH}/${String(messages.at(-1)?.requestId)}`
        );
        expect(failedRun.status).toBe(200);
        expect(failedRun.body.run).toMatchObject({ state: "failed" });
        expect((yield* pick("start")).status).toBeGreaterThanOrEqual(400);
        expect(messages).toHaveLength(beforeRepeat + 1);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "starts a private Capy thread without a captain and links an existing thread",
    () =>
      Effect.gen(function* () {
        const { messages } = yield* capy;
        const {
          call,
          path,
          agentPath,
          secondPath,
          thirdPath,
          fieldId,
          connectionId,
          choices,
        } = yield* handoffList("handoff-solo");
        const solo = (yield* choices()).find(
          (entry) =>
            entry.agent._tag === "Harness" &&
            entry.thread === undefined &&
            entry.target?.id === "project"
        );
        expect(solo?.modes).toEqual(["assign", "start"]);
        const listedThreads = (yield* choices()).flatMap(
          ({ thread, target }) =>
            thread === undefined ? [] : [{ title: thread.title, target }]
        );
        expect(listedThreads).toContainEqual({
          title: "Docs pass",
          target: { id: "project", label: "Project" },
        });
        expect(listedThreads.map(({ title }) => title)).not.toContain("Lander");
        const claim = (result: {
          body: { values: Record<string, { claim: unknown }> };
        }) => result.body.values[fieldId]?.claim;
        const put = (body: Record<string, unknown>, at = agentPath) =>
          call(at, json("PUT", body));

        expect(
          (yield* put({
            mode: "inform",
            agent: solo?.agent,
            target: solo?.target,
          })).status
        ).toBeGreaterThanOrEqual(400);
        const started = yield* put({
          mode: "start",
          agent: solo?.agent,
          target: solo?.target,
        });
        expect([started.status, started.body.reason]).toEqual([200, undefined]);
        expect(claim(started)).toMatchObject({
          mode: "start",
          agent: { _tag: "Harness" },
          runId: expect.stringMatching(RUN_ID),
        });
        expect(statusOf(started)).toEqual(choicesOf("OptDoing"));
        expect(messages.at(-1)).toMatchObject({
          projectId: "project",
          visibility: "private",
        });
        expect(messages.at(-1)).not.toHaveProperty("captainId");
        const db = yield* Database;
        yield* Effect.promise(() =>
          db
            .update(agentRun)
            .set({ state: "done" })
            .where(eq(agentRun.id, String(messages.at(-1)?.requestId)))
        );

        const existing = yield* call(
          RUNS_PATH,
          json("POST", {
            connectionId,
            captainId: "lander",
            targetId: "other",
            prompt: "Tidy the docs.",
            source: { _tag: "Direct" },
            bound: false,
          })
        );
        expect(existing.status).toBe(201);
        const thread = (yield* choices()).find(
          (entry) => entry.thread?.id === existing.body.id
        );
        expect(thread).toMatchObject({
          modes: ["assign"],
          agent: { _tag: "Captain", captainId: "lander" },
          target: { id: "other" },
        });
        const sent = messages.length;
        expect(
          (yield* put({
            mode: "start",
            runId: existing.body.id,
            agent: thread?.agent,
            target: thread?.target,
          })).status
        ).toBeGreaterThanOrEqual(400);
        expect(
          (yield* put({
            runId: "arun_not_mine",
            agent: thread?.agent,
            target: thread?.target,
          })).status
        ).toBeGreaterThanOrEqual(400);
        const linked = yield* put(
          {
            runId: existing.body.id,
            agent: thread?.agent,
            target: thread?.target,
          },
          secondPath
        );
        expect(linked.status).toBe(200);
        expect(claim(linked)).toMatchObject({
          runId: existing.body.id,
          agent: { _tag: "Captain", captainId: "lander" },
          target: { id: "other" },
          linkedFrom: "manual",
        });
        expect(claim(linked)).not.toHaveProperty("mode");
        expect(statusOf(linked)).toEqual(choicesOf("OptDoing"));
        expect(messages).toHaveLength(sent);
        const reread = yield* call(path, json("GET"));
        expect(claim({ body: taskIn(reread, linked.body.id) })).toMatchObject({
          runId: existing.body.id,
        });

        const done = (yield* choices()).find(
          (entry) => entry.thread?.state === "done"
        );
        expect(done?.thread).toBeDefined();
        const linkedDone = yield* put(
          {
            runId: done?.thread?.id,
            agent: done?.agent,
            target: done?.target,
          },
          thirdPath
        );
        expect(linkedDone.status).toBe(200);
        expect(statusOf(linkedDone)).toEqual(choicesOf("OptTodo"));
      }).pipe(Effect.scoped)
  );
});
