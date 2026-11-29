import { expect } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Database } from "@avazal/db/client";
import { trigger } from "@avazal/db/schema";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { type ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import { RUN_HEADER } from "@avazal/schema/public/agent-authentication";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { makeFetch } from "../../src/app";
import {
  ChatApiHarness,
  conversationNamed,
  signedInWithBoard,
} from "../chat/chat-read-harness";
import { API_ORIGIN } from "../worker/worker-harness";

const post = Effect.map(
  makeFetch,
  (fetch) => (path: string, headers: Record<string, string>, body: unknown) =>
    Effect.promise(async () => {
      const response = await fetch(
        new Request(`${API_ORIGIN}${path}`, {
          method: "POST",
          headers: {
            accept: "application/json, text/event-stream",
            "content-type": "application/json",
            ...headers,
          },
          body: JSON.stringify(body),
        })
      );
      const text = await response.text();
      return {
        status: response.status,
        body: text === "" ? undefined : JSON.parse(text),
      };
    })
);

const seal = (text: string) => new TextEncoder().encode(text);

const runIn = (
  owner: Session,
  conversationId: ConversationId,
  id: `arun_${string}`,
  triggerId?: TriggerId
) =>
  Effect.gen(function* () {
    const store = yield* RunStore;
    const run = {
      id: AgentRunId.make(id),
      organizationId: owner.organizationId,
      requesterUserId: owner.userId,
      connectionId: null,
      access: "mirror" as const,
      harness: "claude",
      title: "Checkout fails",
      target: null,
      state: "working",
      externalId: null,
      externalUrl: null,
      source: {
        _tag: "ChatThread" as const,
        conversationId,
        threadRootId: ExternalId.make("1700000000.000100"),
        label: "#design",
      },
      bound: false,
      cursor: null,
    };
    yield* triggerId === undefined
      ? store.create(run)
      : store.createWithin(run, { limit: 5, since: new Date(0), triggerId });
    return run.id;
  });

const triggerOf = (owner: Session, id: TriggerId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.insert(trigger).values({
        id,
        organizationId: owner.organizationId,
        ownerUserId: owner.userId,
        scope: "personal",
        name: seal("Checkout bugs"),
        when: seal("[]"),
        prompt: seal("Find the cause."),
        enabled: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    )
  );

const setup = (slug: string) =>
  Effect.gen(function* () {
    const board = yield* signedInWithBoard(slug);
    const design = (yield* conversationNamed(
      board.call,
      board.workspaceId,
      "design"
    )) as ConversationId;
    const created = yield* board.call("/v1/agents/keys", {
      method: "POST",
      body: JSON.stringify({
        name: "Run agent",
        scopes: ["chat:read", "chat:write"],
      }),
    });
    const secret: string = created.body.secret;
    const rpc = yield* post;
    const owner = board.owner;
    const triggerId = TriggerId.make(`trg_${slug}`);
    yield* triggerOf(owner, triggerId);
    const triggerRun = yield* runIn(
      owner,
      design,
      `arun_${slug}_trigger`,
      triggerId
    );
    const personRun = yield* runIn(owner, design, `arun_${slug}_person`);
    const as =
      (runId?: string) =>
      (tool: string, body: unknown = {}) =>
        rpc(
          `/v1/${tool.replace("_", ".")}`,
          {
            "x-api-key": secret,
            ...(runId === undefined ? {} : { [RUN_HEADER]: runId }),
          },
          body
        );
    return { design, rpc, secret, triggerRun, personRun, as };
  });

const task = (conversationId: ConversationId) => ({
  conversationId,
  listId: "F0BUGS",
  title: "Export hangs",
});

it.live(ChatApiHarness, 120_000)("run gate on the public api", (it) => {
  it.effect(
    "a trigger run may read, draft and report, and is refused writes",
    () =>
      Effect.gen(function* () {
        const { design, triggerRun, as } = yield* setup("gate-trigger");
        const call = as(triggerRun);

        const send = yield* call("messages_send", {
          conversationId: design,
          text: "Fixed",
        });
        const tasks = yield* call("tasks_create", task(design));
        const draft = yield* call("messages_draft", {
          conversationId: design,
          text: "Here is a fix",
        });
        const report = yield* call("runs_report", {
          summary: "Drafted a reply",
          status: "done",
          outcomes: [],
        });

        expect([send.status, send.body._tag]).toEqual([409, "AskFirst"]);
        expect([tasks.status, tasks.body._tag]).toEqual([
          403,
          "ToolNotGranted",
        ]);
        expect(draft.status).toBe(200);
        expect(report.status).toBe(200);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a trigger run can't act outside the conversation it was handed",
    () =>
      Effect.gen(function* () {
        const { triggerRun, as } = yield* setup("gate-place");
        const draft = yield* as(triggerRun)("messages_draft", {
          conversationId: "chcv_elsewhere",
          text: "Here is a fix",
        });
        expect([draft.status, draft.body._tag]).toEqual([403, "OutsideRun"]);
      }).pipe(Effect.scoped)
  );

  it.effect("a run that can't be resolved fails closed", () =>
    Effect.gen(function* () {
      const { design, as } = yield* setup("gate-unknown");
      const unknown = yield* as("arun_missing")("messages_list", {
        conversationId: design,
      });
      const malformed = yield* as("not-a-run")("messages_list", {
        conversationId: design,
      });
      expect([unknown.status, unknown.body._tag]).toEqual([403, "OutsideRun"]);
      expect([malformed.status, malformed.body._tag]).toEqual([
        403,
        "OutsideRun",
      ]);
    }).pipe(Effect.scoped)
  );

  it.effect("a person-started run keeps its in-app tools", () =>
    Effect.gen(function* () {
      const { design, personRun, as } = yield* setup("gate-person");
      const call = as(personRun);
      const tasks = yield* call("tasks_create", task(design));
      const draft = yield* call("messages_draft", {
        conversationId: design,
        text: "Here is a fix",
      });
      const report = yield* call("runs_report", {
        summary: "Filed it",
        status: "done",
        outcomes: [],
      });

      expect(tasks.body?._tag).not.toBe("ToolNotGranted");
      expect(tasks.status).not.toBe(403);
      expect(draft.status).toBe(200);
      expect(report.status).toBe(200);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "outside a run the key keeps working and report is OutsideRun",
    () =>
      Effect.gen(function* () {
        const { design, as } = yield* setup("gate-none");
        const call = as();
        const draft = yield* call("messages_draft", {
          conversationId: design,
          text: "Here is a fix",
        });
        const report = yield* call("runs_report", {
          summary: "Nothing",
          status: "done",
          outcomes: [],
        });
        expect(draft.status).toBe(200);
        expect([report.status, report.body._tag]).toEqual([403, "OutsideRun"]);
      }).pipe(Effect.scoped)
  );

  it.effect("mcp tool calls from a trigger run go through the gate", () =>
    Effect.gen(function* () {
      const { design, rpc, secret, triggerRun } = yield* setup("gate-mcp");
      const tool = (name: string, args: unknown) =>
        rpc(
          "/mcp",
          { "x-api-key": secret, [RUN_HEADER]: triggerRun },
          {
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: { name, arguments: args },
          }
        );

      const send = yield* tool("messages_send", {
        conversationId: design,
        text: "Fixed",
      });
      const draft = yield* tool("messages_draft", {
        conversationId: design,
        text: "Here is a fix",
      });

      expect(send.body.result.isError).toBe(true);
      expect(send.body.result.content[0].text).toContain("AskFirst");
      expect(draft.body.result.isError).toBe(false);
    }).pipe(Effect.scoped)
  );
});
