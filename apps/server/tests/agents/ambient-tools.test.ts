import { describe, expect, test } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Asks } from "@avazal/agents/services/asks";
import { RunEffects } from "@avazal/agents/services/run-undo";
import type { StoredReceipt } from "@avazal/ambient/repositories/receipt-store";
import { AmbientEffects } from "@avazal/ambient/services/ambient-effects";
import { Membership } from "@avazal/auth/membership/membership";
import type { RunEvent } from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { EffectNotUndoable, ReceiptId } from "@avazal/schema/ambient/effects";
import { LinkId } from "@avazal/schema/ambient/links";
import { ConversationId } from "@avazal/schema/chat/ids";
import { type Member, OrganizationId } from "@avazal/schema/principal";
import { operationsAt, TRIGGER_TOOLS } from "@avazal/schema/public/catalog";
import type { RunGrant } from "@avazal/schema/public/runs";
import { Effect, Layer } from "effect";
import { RunEffectsLive } from "../../src/ambient/run-effects";
import { RunGate, RunGateLive } from "../../src/public/run-gate";
import { RunToolsLive } from "../../src/public/run-tools";

const CONVERSATION = ConversationId.make("chcv_tools");
const RUN = AgentRunId.make("arun_tools");
const OWNER = { organizationId: "org_tools", userId: "usr_owner" } as Member;

const grantOf = (tools: readonly string[]): RunGrant => ({
  runId: RUN,
  organizationId: OrganizationId.make("org_tools"),
  place: { conversationId: CONVERSATION },
  tools,
});

const hosted = grantOf([...operationsAt("read"), ...operationsAt("inApp")]);
const trigger = grantOf(TRIGGER_TOOLS);

const message = { conversationId: CONVERSATION, messageId: "1.0001" };

const INPUTS = {
  tasks_create: {
    conversationId: CONVERSATION,
    listId: "F0BUGS",
    title: "Export hangs",
  },
  reminders_set: { ...message, at: "2030-01-01T09:00:00.000Z" },
  notices_send: { ...message, who: "mem_maya", template: "needs_you" },
  links_add: {
    from: { _tag: "Avazal", id: CONVERSATION, message: "1.0001", thread: null },
    to: { _tag: "LinearIssue", workspace: "acme", identifier: "ENG-412" },
    kind: "about",
  },
} as const;

const harness = () => {
  const events: RunEvent[] = [];
  const byStep = new Map<string, StoredReceipt>();
  const undone: string[] = [];

  const applied = (stepKey: string) =>
    Effect.sync(() => {
      const existing = byStep.get(stepKey);
      if (existing !== undefined) {
        return existing;
      }
      const receipt = {
        id: ReceiptId.make(`arcp_${byStep.size + 1}`),
        effect: { _tag: "AddLink", linkId: LinkId.make("blnk_1") },
        target: INPUTS.links_add.to,
        at: new Date(0),
        actorId: OWNER.userId,
        organizationId: OWNER.organizationId,
        recipientId: null,
      } as StoredReceipt;
      byStep.set(stepKey, receipt);
      return receipt;
    });

  const effects = Layer.mock(AmbientEffects, {
    createTask: (_member, _input, origin) => applied(origin.stepKey),
    remind: (_member, _input, origin) => applied(origin.stepKey),
    notify: (_member, _input, origin) => applied(origin.stepKey),
    link: (_member, _input, origin) => applied(origin.stepKey),
    undo: (_member, id) =>
      undone.includes(id)
        ? Effect.fail(new EffectNotUndoable({ message: "Already undone." }))
        : Effect.sync(() => {
            undone.push(id);
          }),
  });

  const layer = Layer.mergeAll(RunGateLive, RunEffectsLive).pipe(
    Layer.provide(RunToolsLive),
    Layer.provideMerge(
      Layer.mergeAll(
        effects,
        Layer.mock(RunStore, {
          append: (_run, appended) =>
            Effect.sync(() => {
              events.push(...appended.map(({ event }) => event));
              return [];
            }),
          row: () =>
            Effect.succeedSome({ requesterUserId: OWNER.userId } as never),
        }),
        Layer.mock(Asks, { unlocks: () => Effect.succeed(false) }),
        Layer.mock(Membership, { lookup: () => Effect.succeedSome(OWNER) })
      )
    )
  );

  const run = <A, E>(effect: Effect.Effect<A, E, RunGate | RunEffects>) =>
    Effect.runPromise(Effect.provide(effect, layer));

  const call = (grant: RunGrant, tool: string, input: object, callId = "c1") =>
    run(
      RunGate.pipe(
        Effect.flatMap((gate) =>
          gate.call(grant, { callId, tool, input: input as never })
        ),
        Effect.either
      )
    );

  const revert = (tool: string, ref: string) =>
    run(
      RunEffects.pipe(
        Effect.flatMap((service) => service.revert(OWNER, { tool, ref })),
        Effect.either,
        Effect.map((result) =>
          result._tag === "Left" ? result.left._tag : "ok"
        )
      )
    );

  return { call, revert, events, byStep, undone };
};

const finished = (events: readonly RunEvent[]) =>
  events.flatMap((event) => (event._tag === "StepFinished" ? [event] : []));

describe("ambient tools through RunGate", () => {
  test.each(
    Object.entries(INPUTS)
  )("%s is inApp, runs at once under a hosted grant and records its undo", async (tool, input) => {
    const { call, events, byStep } = harness();
    const result = await call(hosted, tool, input);
    expect(result._tag).toBe("Right");
    expect([...byStep.keys()]).toEqual([`${RUN}:avazal:c1`]);
    expect(finished(events)).toEqual([
      expect.objectContaining({
        outcome: "ok",
        risk: "inApp",
        undo: { tool, ref: "arcp_1" },
      }),
    ]);
  });

  test.each(
    Object.keys(INPUTS)
  )("%s is refused under a trigger grant and nothing runs", async (tool) => {
    const { call, byStep, events } = harness();
    const result = await call(
      trigger,
      tool,
      INPUTS[tool as keyof typeof INPUTS]
    );
    expect(result._tag === "Left" && result.left._tag).toBe("ToolNotGranted");
    expect(byStep.size).toBe(0);
    expect(events).toEqual([]);
  });

  test("a retried call is applied once", async () => {
    const { call, byStep } = harness();
    await call(hosted, "links_add", INPUTS.links_add, "c7");
    await call(hosted, "links_add", INPUTS.links_add, "c7");
    expect(byStep.size).toBe(1);
  });

  test("input that doesn't match the schema fails the step", async () => {
    const { call, events } = harness();
    const result = await call(hosted, "notices_send", {
      ...message,
      who: "mem_maya",
      template: "write anything",
    });
    expect(result._tag === "Left" && result.left._tag).toBe("ToolFailed");
    expect(finished(events).map(({ outcome }) => outcome)).toEqual(["failed"]);
  });

  test("another conversation is outside the run", async () => {
    const { call } = harness();
    const result = await call(hosted, "reminders_set", {
      ...INPUTS.reminders_set,
      conversationId: "chcv_elsewhere",
    });
    expect(result._tag === "Left" && result.left._tag).toBe("OutsideRun");
  });

  test("run undo reverts an ambient receipt once and refuses other steps", async () => {
    const { revert, undone } = harness();
    expect(await revert("links_add", "arcp_1")).toBe("ok");
    expect(undone).toEqual(["arcp_1"]);
    expect(await revert("links_add", "arcp_1")).toBe("NotUndoable");
    expect(await revert("messages_send", "arcp_2")).toBe("NotUndoable");
    expect(await revert("links_add", "not-a-receipt")).toBe("NotUndoable");
  });
});
