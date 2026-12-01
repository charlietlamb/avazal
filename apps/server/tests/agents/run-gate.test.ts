import { describe, expect, test } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Asks, actionHash } from "@avazal/agents/services/asks";
import type {
  AskAction,
  RunEvent,
  ToolInput,
} from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { OrganizationId, RunGrant } from "@avazal/schema/principal";
import { personTools, triggerTools } from "@avazal/schema/public/catalog";
import { Effect, Layer, Schema } from "effect";
import {
  grantFor,
  RunGate,
  RunGateLive,
  RunTools,
  ToolFailed,
} from "../../src/public/run-gate";

const CONVERSATION = ConversationId.make("chcv_run");

const grantOf = (tools: readonly string[]): RunGrant => ({
  runId: AgentRunId.make("arun_gate"),
  organizationId: OrganizationId.make("org_gate"),
  place: { conversationId: CONVERSATION },
  tools,
});

const hosted = grantOf(personTools());

const trigger = grantOf(triggerTools());

const send = { conversation: CONVERSATION, text: "Fixed" };

const harness = (approved: readonly AskAction[] = []) => {
  const events: RunEvent[] = [];
  const invoked: string[] = [];
  const unused = new Set(approved.map(actionHash));
  const layer = RunGateLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.mock(RunStore, {
          append: (_run, appended) =>
            Effect.sync(() => {
              events.push(...appended.map(({ event }) => event));
              return [];
            }),
        }),
        Layer.mock(Asks, {
          unlocks: (_runId, action) =>
            Effect.sync(() => unused.delete(actionHash(action))),
        }),
        Layer.succeed(RunTools, {
          invoke: (_grant, operation, input) => {
            invoked.push(operation.name);
            return input.fail === true
              ? Effect.fail(
                  new ToolFailed({ tool: operation.name, message: "boom" })
                )
              : Effect.succeed({
                  undo: { tool: operation.name, ref: "ref_1" },
                });
          },
        })
      )
    )
  );
  const call = (grant: RunGrant, tool: string, input: ToolInput = {}) =>
    Effect.runPromise(
      RunGate.pipe(
        Effect.flatMap((gate) =>
          gate.call(grant, { callId: `c${invoked.length}`, tool, input })
        ),
        Effect.either,
        Effect.map((result) =>
          result._tag === "Left" ? result.left._tag : "ok"
        ),
        Effect.provide(layer)
      )
    );
  return { call, events, invoked };
};

describe("RunGate", () => {
  test("a granted read runs and is recorded once as a read step", async () => {
    const { call, events, invoked } = harness();
    expect(
      await call(hosted, "messages_list", { conversation: CONVERSATION })
    ).toBe("ok");
    expect(invoked).toEqual(["messages_list"]);
    expect(events).toEqual([
      expect.objectContaining({
        _tag: "StepStarted",
        stepId: "avazal:c0",
        kind: "tool",
        title: "messages_list",
      }),
      {
        _tag: "StepFinished",
        stepId: "avazal:c0",
        outcome: "ok",
        risk: "read",
        undo: undefined,
      },
    ]);
  });

  test("an in-app call runs at once and its step carries the undo token", async () => {
    const { call, events } = harness();
    const mail = { ...trigger, place: { threadId: "mthr_run" } };
    expect(
      await call(mail, "messages_create", {
        conversation: "mthr_run",
        draft: true,
      })
    ).toBe("ok");
    expect(events.at(-1)).toMatchObject({
      _tag: "StepFinished",
      risk: "inApp",
      undo: { tool: "messages_create", ref: "ref_1" },
    });
  });

  test("a read or in-app tool outside the grant, or an unknown one, is ToolNotGranted", async () => {
    const { call, invoked } = harness();
    expect(await call(grantOf(["runs_update"]), "messages_list")).toBe(
      "ToolNotGranted"
    );
    expect(await call(hosted, "runs_answer")).toBe("ToolNotGranted");
    expect(await call(hosted, "messages_react")).toBe("ToolNotGranted");
    expect(invoked).toEqual([]);
  });

  test("naming another conversation or thread is OutsideRun", async () => {
    const { call, invoked } = harness();
    expect(
      await call(hosted, "messages_list", { conversation: "chcv_other" })
    ).toBe("OutsideRun");
    expect(await call(hosted, "conversations_get", { id: "mthr_1" })).toBe(
      "OutsideRun"
    );
    expect(invoked).toEqual([]);
  });

  test("a run started from a thread may reply in that thread and no other", async () => {
    const grant = grantFor({
      id: "arun_thread",
      organizationId: "org_gate",
      triggerId: "trg_thread",
      source: {
        _tag: "ChatThread",
        conversationId: CONVERSATION,
        threadRootId: ExternalId.make("1.000100"),
        label: "#run",
      },
    });
    const { call, invoked } = harness();
    expect(
      await call(grant, "messages_create", {
        ...send,
        draft: true,
        thread: "chcv_run@1.000100",
      })
    ).toBe("ok");
    expect(
      await call(grant, "messages_create", {
        ...send,
        draft: true,
        thread: "chcv_run@2.000200",
      })
    ).toBe("OutsideRun");
    expect(invoked).toEqual(["messages_create"]);
  });

  test("outward with no approved ask is AskFirst and nothing runs", async () => {
    const { call, events, invoked } = harness();
    expect(await call(hosted, "messages_create", send)).toBe("AskFirst");
    expect(invoked).toEqual([]);
    expect(events).toEqual([]);
  });

  test("an approved ask unlocks its exact call once", async () => {
    const { call, invoked } = harness([
      { tool: "messages_create", input: send },
    ]);
    expect(
      await call(hosted, "messages_create", { ...send, text: "Other" })
    ).toBe("AskFirst");
    expect(
      await call(hosted, "messages_create", {
        text: "Fixed",
        conversation: CONVERSATION,
      })
    ).toBe("ok");
    expect(await call(hosted, "messages_create", send)).toBe("AskFirst");
    expect(invoked).toEqual(["messages_create"]);
  });

  describe("an askFirst in-app operation", () => {
    const urgentDm = { assistant: { notices: { urgent: { slackDm: true } } } };

    test("a settings change outside the assistant runs without an ask", async () => {
      const { call, invoked } = harness();
      expect(
        await call(hosted, "settings_update", { calendars: { shown: [] } })
      ).toBe("ok");
      expect(invoked).toEqual(["settings_update"]);
    });

    test("AK-03: a run with no approval is AskFirst and nothing runs", async () => {
      const { call, events, invoked } = harness();
      expect(await call(hosted, "settings_update", urgentDm)).toBe("AskFirst");
      expect(invoked).toEqual([]);
      expect(events).toEqual([]);
    });

    test("AK-04: a run with an approved ask runs it once", async () => {
      const { call, invoked } = harness([
        { tool: "settings_update", input: urgentDm },
      ]);
      expect(await call(hosted, "settings_update", urgentDm)).toBe("ok");
      expect(await call(hosted, "settings_update", urgentDm)).toBe("AskFirst");
      expect(invoked).toEqual(["settings_update"]);
    });

    test("AK-05: an approved ask doesn't unlock a different input", async () => {
      const { call, invoked } = harness([
        { tool: "settings_update", input: urgentDm },
      ]);
      expect(
        await call(hosted, "settings_update", {
          assistant: { notices: { agent: { slackDm: false } } },
        })
      ).toBe("AskFirst");
      expect(invoked).toEqual([]);
    });
  });

  test("a trigger grant drafts freely but every outward call asks first", async () => {
    const { call } = harness();
    expect(
      await call(trigger, "messages_list", { conversation: CONVERSATION })
    ).toBe("ok");
    expect(await call(trigger, "runs_update")).toBe("ok");
    expect(
      await call(trigger, "messages_create", {
        conversation: CONVERSATION,
        draft: true,
        text: "Draft",
      })
    ).toBe("ok");
    expect(await call(trigger, "messages_create", send)).toBe("AskFirst");
    expect(await call(trigger, "messages_send", { id: "mdrf_d" })).toBe(
      "AskFirst"
    );
    expect(await call(trigger, "files_delete")).toBe("ToolNotGranted");
  });

  const ROOT = "1.000100";
  const OTHER = "chcv_other";
  const pinned: RunGrant = {
    ...trigger,
    place: { conversationId: CONVERSATION, threadRootId: ROOT },
  };
  const posting: RunGrant = {
    ...pinned,
    preapproved: ["messages_create"],
    places: [{ conversationId: CONVERSATION, threadRootId: ROOT }],
    reads: [CONVERSATION],
  };
  const unconfined: RunGrant = {
    ...pinned,
    preapproved: [],
    places: [],
    reads: null,
  };
  const reply = { ...send, thread: `${CONVERSATION}@${ROOT}` };

  test("LK-02 a trigger run is refused every tool outside its grant", async () => {
    const { call, invoked } = harness();
    for (const tool of ["files_delete", "triggers_create", "asks_update"]) {
      expect(await call(posting, tool)).toBe("ToolNotGranted");
    }
    expect(invoked).toEqual([]);
  });

  test("a pre-approved send inside its place runs without an ask", async () => {
    const { call, invoked } = harness();
    expect(await call(posting, "messages_create", reply)).toBe("ok");
    expect(invoked).toEqual(["messages_create"]);
  });

  test("LK-03 a run that can post reads only its place and declared reads, never search", async () => {
    const { call, invoked } = harness();
    expect(
      await call(posting, "messages_list", { conversation: CONVERSATION })
    ).toBe("ok");
    expect(await call(posting, "messages_list", { conversation: OTHER })).toBe(
      "OutsideRun"
    );
    expect(await call(posting, "messages_list", { query: "dm" })).toBe(
      "OutsideRun"
    );
    expect(await call(posting, "search_query", { q: "dm" })).toBe("OutsideRun");
    expect(invoked).toEqual(["messages_list"]);
  });

  test("LK-04 a run with nothing pre-approved reads anywhere and still asks to send", async () => {
    const { call } = harness();
    expect(
      await call(unconfined, "messages_list", { conversation: OTHER })
    ).toBe("ok");
    expect(await call(unconfined, "messages_list", { query: "dm" })).toBe("ok");
    expect(await call(unconfined, "messages_create", reply)).toBe("AskFirst");
  });

  test("LK-05 a send that drops the pinned thread is refused", async () => {
    const { call, invoked } = harness([
      { tool: "messages_create", input: send },
    ]);
    expect(await call(posting, "messages_create", send)).toBe("OutsideRun");
    expect(await call(pinned, "messages_create", send)).toBe("OutsideRun");
    expect(invoked).toEqual([]);
  });

  test("LK-06 a send to a sibling thread in the same channel is refused", async () => {
    const { call, invoked } = harness();
    expect(
      await call(posting, "messages_create", {
        ...send,
        draft: true,
        thread: "chcv_run@2.000200",
      })
    ).toBe("OutsideRun");
    expect(invoked).toEqual([]);
  });

  test("a pre-approval never reaches a place outside the snapshot", async () => {
    const { call, invoked } = harness();
    expect(
      await call(posting, "messages_create", {
        ...reply,
        conversation: OTHER,
        thread: `${OTHER}@${ROOT}`,
      })
    ).toBe("OutsideRun");
    expect(invoked).toEqual([]);
  });

  test("an old run row decodes to a grant with nothing pre-approved and its place-only reads", () => {
    const row = {
      id: "arun_old",
      organizationId: "org_gate",
      triggerId: "trg_old",
      source: {
        _tag: "ChatThread" as const,
        conversationId: CONVERSATION,
        threadRootId: ExternalId.make(ROOT),
        label: "#run",
      },
    };
    const legacy = { ...row, preapproved: null, places: null, reads: null };
    expect(grantFor(row)).toEqual(grantFor(legacy));
    expect(grantFor(legacy)).not.toHaveProperty("preapproved");
    expect(
      grantFor({
        ...row,
        preapproved: ["messages_create"],
        places: [{ conversationId: CONVERSATION, threadRootId: ROOT }],
        reads: [CONVERSATION],
      })
    ).toMatchObject({
      preapproved: ["messages_create"],
      reads: [CONVERSATION],
    });
  });

  test("an old-shape grant decodes and acts as before approvals existed, apart from LK-05", async () => {
    const legacy = Schema.decodeUnknownSync(RunGrant)({
      runId: "arun_old",
      organizationId: "org_gate",
      place: { conversationId: CONVERSATION },
      tools: triggerTools(),
    });
    expect(legacy).not.toHaveProperty("reads");
    const { call, invoked } = harness();
    expect([
      await call(legacy, "messages_list", { conversation: CONVERSATION }),
      await call(legacy, "messages_list", { conversation: OTHER }),
      await call(legacy, "messages_list", { query: "dm" }),
      await call(legacy, "messages_create", { ...send, draft: true }),
      await call(legacy, "messages_create", {
        ...send,
        conversation: OTHER,
        draft: true,
      }),
      await call(legacy, "messages_create", send),
    ]).toEqual(["ok", "OutsideRun", "ok", "ok", "OutsideRun", "AskFirst"]);
    expect(invoked).toEqual([
      "messages_list",
      "messages_list",
      "messages_create",
    ]);
  });

  test("a grant can only pre-approve messages_send", () => {
    const minted = {
      runId: "arun_new",
      organizationId: "org_gate",
      place: { conversationId: CONVERSATION },
      tools: triggerTools(),
      places: [{ conversationId: CONVERSATION }],
      reads: [CONVERSATION],
    };
    const decode = Schema.decodeUnknownEither(RunGrant);
    expect(decode({ ...minted, preapproved: ["messages_create"] })._tag).toBe(
      "Right"
    );
    expect(decode({ ...minted, preapproved: ["files_delete"] })._tag).toBe(
      "Left"
    );
    expect(
      grantFor({
        id: "arun_new",
        organizationId: "org_gate",
        triggerId: "trg_new",
        source: {
          _tag: "ChatThread",
          conversationId: CONVERSATION,
          threadRootId: ExternalId.make(ROOT),
          label: "#run",
        },
        preapproved: ["messages_send"],
        places: [{ conversationId: CONVERSATION }],
        reads: [CONVERSATION],
      })
    ).not.toHaveProperty("preapproved");
  });

  test("a failed call finishes its step as failed", async () => {
    const { call, events } = harness();
    expect(await call(hosted, "documents_update", { fail: true })).toBe(
      "ToolFailed"
    );
    expect(events.at(-1)).toMatchObject({
      _tag: "StepFinished",
      outcome: "failed",
      summary: "boom",
    });
  });
});
