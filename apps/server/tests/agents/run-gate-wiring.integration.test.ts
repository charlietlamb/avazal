import { expect } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import {
  AgentCredentials,
  AgentCredentialsLive,
} from "@avazal/auth/agents/agent-credentials";
import { Membership, MembershipLive } from "@avazal/auth/membership/membership";
import { Database } from "@avazal/db/client";
import { agentConnection, agentRun, member, trigger } from "@avazal/db/schema";
import { AGENT_SCOPES } from "@avazal/schema/agents/agent-scopes";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { type ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  OrganizationId,
  type RunApprovals,
  type Session,
  UserId,
} from "@avazal/schema/principal";
import { RUN_HEADER } from "@avazal/schema/public/agent-authentication";
import { MCP_PATH } from "@avazal/schema/public/endpoints";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Layer, Option } from "effect";
import { makeFetch } from "../../src/app";
import { grantFor } from "../../src/public/run-gate";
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

const ROOT = ExternalId.make("1700000000.000100");

const sendInThread = (design: ConversationId): RunApprovals => ({
  preapproved: ["messages_create"],
  places: [{ conversationId: design, threadRootId: ROOT }],
  reads: [design],
});

const runIn = (
  owner: Session,
  conversationId: ConversationId,
  id: `arun_${string}`,
  triggerId?: TriggerId,
  approvals?: RunApprovals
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
        threadRootId: ROOT,
        label: "#design",
      },
      bound: false,
      cursor: null,
    };
    yield* triggerId === undefined
      ? store.create(run)
      : store.createWithin(
          run,
          { cause: "message", limit: 5, since: new Date(0), triggerId },
          approvals
        );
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

const connectionOf = (owner: Session, id: `acred_${string}`) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.insert(agentConnection).values({
        id,
        organizationId: owner.organizationId,
        ownerUserId: owner.userId,
        provider: "anthropic",
        accessKind: "key",
        label: "Claude Code",
        principal: "owner",
        hint: "1234",
        shared: false,
        status: "ok",
        secret: seal("sk-ant-test"),
        targets: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    )
  ).pipe(Effect.as(id));

const runKey = (owner: Session, runId: AgentRunId) =>
  Effect.gen(function* () {
    const membership = yield* Membership;
    const credentials = yield* AgentCredentials;
    const member = yield* membership
      .lookup(
        UserId.make(owner.userId),
        OrganizationId.make(owner.organizationId)
      )
      .pipe(Effect.flatten, Effect.orDie);
    const created = yield* credentials.create(
      member,
      { name: "Run key", scopes: [...AGENT_SCOPES] },
      { runId }
    );
    return created.secret;
  }).pipe(Effect.provide(Layer.merge(MembershipLive, AgentCredentialsLive)));

const setup = (
  slug: string,
  approvalsOf?: (design: ConversationId) => RunApprovals
) =>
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
        scopes: [...AGENT_SCOPES],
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
      triggerId,
      approvalsOf?.(design)
    );
    const personRun = yield* runIn(owner, design, `arun_${slug}_person`);
    const runKeys = new Map<string, string>([
      [triggerRun, yield* runKey(owner, triggerRun)],
      [personRun, yield* runKey(owner, personRun)],
    ]);
    const keyFor = (runId?: string) => runKeys.get(runId ?? "") ?? secret;
    const as =
      (runId?: string) =>
      (tool: string, body: unknown = {}) =>
        rpc(
          `/workspace/v1/${tool.replace("_", ".")}`,
          {
            "x-api-key": keyFor(runId),
            ...(runId === undefined ? {} : { [RUN_HEADER]: runId }),
          },
          body
        );
    const general = (yield* conversationNamed(
      board.call,
      board.workspaceId,
      "general"
    )) as ConversationId;
    return {
      call: board.call,
      owner,
      design,
      general,
      rpc,
      personal: secret,
      keyFor,
      secret: keyFor(triggerRun),
      triggerRun,
      personRun,
      as,
    };
  });

const rootOf = (conversation: ConversationId) => `${conversation}@${ROOT}`;

const upload = {
  filename: "plan.txt",
  contentType: "text/plain",
  data: btoa("plan"),
};

const task = (conversation: ConversationId) => ({
  list: `${conversation}/F0BUGS`,
  title: "Export hangs",
});

const reported = { summary: "Filed it", status: "done", outcomes: [] };

it.live(ChatApiHarness, 120_000)("run gate on the public api", (it) => {
  it.effect(
    "a trigger run may read, draft and report, and is refused writes",
    () =>
      Effect.gen(function* () {
        const { design, triggerRun, as } = yield* setup("gate-trigger");
        const call = as(triggerRun);

        const send = yield* call("messages_create", {
          conversation: design,
          thread: rootOf(design),
          text: "Fixed",
        });
        const file = yield* call("files_create", upload);
        const draft = yield* call("messages_create", {
          draft: true,
          conversation: design,
          text: "Here is a fix",
        });
        const report = yield* call("runs_update", {
          summary: "Drafted a reply",
          status: "done",
          outcomes: [],
        });

        expect([send.status, send.body._tag]).toEqual([409, "AskFirst"]);
        expect([file.status, file.body._tag]).toEqual([403, "ToolNotGranted"]);
        expect(draft.status).toBe(200);
        expect(report.status).toBe(200);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a trigger run can't act outside the conversation it was handed",
    () =>
      Effect.gen(function* () {
        const { triggerRun, as } = yield* setup("gate-place");
        const draft = yield* as(triggerRun)("messages_create", {
          draft: true,
          conversation: "chcv_elsewhere",
          text: "Here is a fix",
        });
        expect([draft.status, draft.body._tag]).toEqual([403, "OutsideRun"]);
      }).pipe(Effect.scoped)
  );

  it.effect("a run that can't be resolved fails closed", () =>
    Effect.gen(function* () {
      const { design, as } = yield* setup("gate-unknown");
      const unknown = yield* as("arun_missing")("messages_list", {
        conversation: design,
      });
      const malformed = yield* as("not-a-run")("messages_list", {
        conversation: design,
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
      const file = yield* call("files_create", upload);
      const draft = yield* call("messages_create", {
        draft: true,
        conversation: design,
        text: "Here is a fix",
      });
      const report = yield* call("runs_update", {
        summary: "Filed it",
        status: "done",
        outcomes: [],
      });

      expect(file.body?._tag).not.toBe("ToolNotGranted");
      expect(file.status).not.toBe(403);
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
        const draft = yield* call("messages_create", {
          draft: true,
          conversation: design,
          text: "Here is a fix",
        });
        const report = yield* call("runs_update", {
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
          MCP_PATH,
          { "x-api-key": secret, [RUN_HEADER]: triggerRun },
          {
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: { name, arguments: args },
          }
        );

      const send = yield* tool("send", {
        conversation: design,
        thread: rootOf(design),
        text: "Fixed",
      });
      const draft = yield* tool("send", {
        draft: true,
        conversation: design,
        text: "Here is a fix",
      });

      expect(send.body.result.isError).toBe(true);
      expect(send.body.result.content[0].text).toContain("AskFirst");
      expect(draft.body.result.isError).toBe(false);
    }).pipe(Effect.scoped)
  );

  it.effect("a rule a run creates over mcp is saved off as Suggested", () =>
    Effect.gen(function* () {
      const { owner, rpc, keyFor, personRun } = yield* setup("gate-suggest");
      const connectionId = yield* connectionOf(owner, "acred_gate_suggest");
      const created = yield* rpc(
        MCP_PATH,
        { "x-api-key": keyFor(personRun), [RUN_HEADER]: personRun },
        {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: "automation",
            arguments: {
              action: "create",
              draft: {
                name: "Checkout bugs",
                scope: "personal",
                when: {
                  sources: [
                    {
                      _tag: "Message",
                      conditions: [
                        {
                          fieldId: "type",
                          op: { _tag: "Is", values: ["bug"] },
                        },
                      ],
                    },
                  ],
                },
                agent: {
                  _tag: "Connected",
                  connectionId,
                  targetId: "demo",
                },
                prompt: "Find the cause.",
              },
            },
          },
        }
      );
      expect(created.body.result).toMatchObject({ isError: false });
      expect(JSON.parse(created.body.result.content[0].text)).toMatchObject({
        name: "Checkout bugs",
        enabled: false,
        suggested: true,
      });
    }).pipe(Effect.scoped)
  );

  it.effect("the requester's own key acts for their live run, gated", () =>
    Effect.gen(function* () {
      const { design, rpc, personal, triggerRun } = yield* setup("gate-own");
      const own = (path: string, body: unknown) =>
        rpc(path, { "x-api-key": personal, [RUN_HEADER]: triggerRun }, body);
      const draft = yield* own("/workspace/v1/messages.create", {
        draft: true,
        conversation: design,
        text: "Here is a fix",
      });
      const file = yield* own("/workspace/v1/files.create", upload);
      const report = yield* own("/workspace/v1/runs.update", reported);
      expect(draft.status).toBe(200);
      expect([file.status, file.body._tag]).toEqual([403, "ToolNotGranted"]);
      expect(report.status).toBe(200);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "an own key can't act for someone else's or another org's run",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { owner, design, rpc, personal } = yield* setup("gate-theirs");
        const stranger = yield* setup("gate-stranger");
        yield* Effect.promise(() =>
          db.insert(member).values({
            id: "member_gate-theirs_teammate",
            organizationId: owner.organizationId,
            userId: stranger.owner.userId,
            role: "member",
            createdAt: new Date(),
          })
        );
        const teammate = yield* runIn(
          { ...owner, userId: stranger.owner.userId },
          design,
          "arun_gate-theirs_teammate"
        );
        const reportFor = (runId: string) =>
          rpc(
            "/workspace/v1/runs.update",
            { "x-api-key": personal, [RUN_HEADER]: runId },
            reported
          );
        const theirs = yield* reportFor(teammate);
        const elsewhere = yield* reportFor(stranger.personRun);
        expect([theirs.status, theirs.body._tag]).toEqual([403, "OutsideRun"]);
        expect([elsewhere.status, elsewhere.body._tag]).toEqual([
          403,
          "OutsideRun",
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect("an own key can't act for a run that has ended", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { rpc, personal, personRun } = yield* setup("gate-own-ended");
      yield* Effect.promise(() =>
        db
          .update(agentRun)
          .set({ state: "done" })
          .where(eq(agentRun.id, personRun))
      );
      const report = yield* rpc(
        "/workspace/v1/runs.update",
        { "x-api-key": personal, [RUN_HEADER]: personRun },
        reported
      );
      expect([report.status, report.body._tag]).toEqual([403, "OutsideRun"]);
    }).pipe(Effect.scoped)
  );

  it.effect("a run key acts as its run even without the header", () =>
    Effect.gen(function* () {
      const { design, rpc, keyFor, triggerRun } = yield* setup("gate-implied");
      const send = yield* rpc(
        "/workspace/v1/messages.create",
        { "x-api-key": keyFor(triggerRun) },
        { conversation: design, thread: rootOf(design), text: "Fixed" }
      );
      expect([send.status, send.body._tag]).toEqual([409, "AskFirst"]);
    }).pipe(Effect.scoped)
  );

  it.effect("a run key can't act for another run", () =>
    Effect.gen(function* () {
      const { design, rpc, keyFor, triggerRun, personRun } =
        yield* setup("gate-swap");
      const tasks = yield* rpc(
        "/workspace/v1/tasks.create",
        { "x-api-key": keyFor(triggerRun), [RUN_HEADER]: personRun },
        task(design)
      );
      expect([tasks.status, tasks.body._tag]).toEqual([403, "OutsideRun"]);
    }).pipe(Effect.scoped)
  );

  it.effect("PD-07 a run key stops working once its run ends", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { design, rpc, keyFor, triggerRun } = yield* setup("gate-ended");
      yield* Effect.promise(() =>
        db
          .update(agentRun)
          .set({ state: "done" })
          .where(eq(agentRun.id, triggerRun))
      );
      const list = { conversation: design };
      const named = yield* rpc(
        "/workspace/v1/messages.list",
        { "x-api-key": keyFor(triggerRun), [RUN_HEADER]: triggerRun },
        list
      );
      const implied = yield* rpc(
        "/workspace/v1/messages.list",
        { "x-api-key": keyFor(triggerRun) },
        list
      );
      expect([named.status, named.body._tag]).toEqual([401, "KeyRequired"]);
      expect([implied.status, implied.body._tag]).toEqual([401, "KeyRequired"]);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "createWithin persists the approvals snapshot, grantFor copies it, and an old run grants nothing new",
    () =>
      Effect.gen(function* () {
        const store = yield* RunStore;
        const { design, triggerRun, personRun } = yield* setup(
          "gate-snapshot",
          sendInThread
        );
        const grantOf = (runId: AgentRunId) =>
          Effect.map(store.row(runId), (row) =>
            grantFor(Option.getOrThrow(row))
          );
        expect(yield* grantOf(triggerRun)).toMatchObject(sendInThread(design));
        const old = yield* grantOf(personRun);
        expect(old).not.toHaveProperty("preapproved");
        expect(old).not.toHaveProperty("places");
        expect(old).not.toHaveProperty("reads");
      }).pipe(Effect.scoped)
  );

  it.effect(
    "LK-03, LK-05, LK-06: a pre-approved send posts only into its own thread and reads stay confined",
    () =>
      Effect.gen(function* () {
        const { design, general, triggerRun, as } = yield* setup(
          "gate-confined",
          sendInThread
        );
        const call = as(triggerRun);
        const reply = { conversation: design, text: "Fixed" };
        const sent = yield* call("messages_create", {
          ...reply,
          thread: rootOf(design),
        });
        const unpinned = yield* call("messages_create", reply);
        const sibling = yield* call("messages_create", {
          ...reply,
          thread: `${design}@1700000000.000200`,
        });
        const elsewhere = yield* call("messages_list", {
          conversation: general,
        });
        expect(["OutsideRun", "AskFirst"]).not.toContain(sent.body?._tag);
        expect([unpinned.status, unpinned.body._tag]).toEqual([
          403,
          "OutsideRun",
        ]);
        expect([sibling.status, sibling.body._tag]).toEqual([
          403,
          "OutsideRun",
        ]);
        expect([elsewhere.status, elsewhere.body._tag]).toEqual([
          403,
          "OutsideRun",
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "LK-04: a run with nothing pre-approved reads anywhere and still asks before sending",
    () =>
      Effect.gen(function* () {
        const { design, general, triggerRun, as } = yield* setup(
          "gate-unconfined",
          () => ({ preapproved: [], places: [], reads: null })
        );
        const call = as(triggerRun);
        const elsewhere = yield* call("messages_list", {
          conversation: general,
        });
        const send = yield* call("messages_create", {
          conversation: design,
          thread: rootOf(design),
          text: "Fixed",
        });
        expect(elsewhere.status).toBe(200);
        expect([send.status, send.body._tag]).toEqual([409, "AskFirst"]);
      }).pipe(Effect.scoped)
  );

  it.effect("run keys stay out of Settings → API keys", () =>
    Effect.gen(function* () {
      const { call } = yield* setup("gate-hidden");
      const keys = yield* call("/v1/agents/keys");
      expect(
        keys.body.map((key: { readonly name: string }) => key.name)
      ).toEqual(["Run agent"]);
    }).pipe(Effect.scoped)
  );
});
