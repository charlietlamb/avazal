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
import {
  type Member,
  OrganizationId,
  type RunGrant,
} from "@avazal/schema/principal";
import { personTools, triggerTools } from "@avazal/schema/public/catalog";
import { Effect, Layer } from "effect";
import { AMBIENT_TOOLS } from "../../src/ambient/ambient-tools";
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

const hosted = grantOf(personTools());
const trigger = grantOf(triggerTools());

const message = "chcv_tools@1.0001";
const LINEAR = "https://linear.app/acme/issue/ENG-412";

const INPUTS = {
  notifications_create: { message, at: "2030-01-01T09:00:00.000Z" },
} as const;

const OUTWARD = {
  tasks_create: {
    list: "chcv_tools/F0BUGS",
    title: "Export hangs",
    about: message,
  },
  links_create: { from: message, to: LINEAR, kind: "about" },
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
        target: {
          _tag: "LinearIssue",
          workspace: "acme",
          identifier: "ENG-412",
        },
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

  return { call, revert, events, byStep, undone, effects };
};

const finished = (events: readonly RunEvent[]) =>
  events.flatMap((event) => (event._tag === "StepFinished" ? [event] : []));

describe("ambient tools through RunGate", () => {
  test.each(
    Object.entries(OUTWARD)
  )("%s decodes the public input, applies once and returns its undo", async (tool, input) => {
    const decoded = AMBIENT_TOOLS.get(tool);
    expect(decoded).toBeDefined();
    const applied = await Effect.runPromise(
      Effect.provide(
        Effect.flatMap(AmbientEffects, (effects) =>
          (decoded as NonNullable<typeof decoded>)(effects)(OWNER, input, {
            stepKey: "step-1",
          })
        ),
        harness().effects
      )
    );
    expect(applied.undo).toEqual({ tool, ref: "arcp_1" });
  });

  test("tasks_create refuses a list that isn't a Slack List", async () => {
    const decoded = AMBIENT_TOOLS.get("tasks_create");
    const result = await Effect.runPromise(
      Effect.provide(
        Effect.flatMap(AmbientEffects, (effects) =>
          (decoded as NonNullable<typeof decoded>)(effects)(
            OWNER,
            { list: "linear:team:abc", title: "x" },
            { stepKey: "step-2" }
          )
        ).pipe(Effect.either),
        harness().effects
      )
    );
    expect(result._tag === "Left" && result.left._tag).toBe("EffectRejected");
  });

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
    await call(
      hosted,
      "notifications_create",
      INPUTS.notifications_create,
      "c7"
    );
    await call(
      hosted,
      "notifications_create",
      INPUTS.notifications_create,
      "c7"
    );
    expect(byStep.size).toBe(1);
  });

  test("input that doesn't match the schema fails the step", async () => {
    const { call, events } = harness();
    const result = await call(hosted, "notifications_create", {
      message,
      who: "mem_maya",
      template: "write anything",
    });
    expect(result._tag === "Left" && result.left._tag).toBe("ToolFailed");
    expect(finished(events).map(({ outcome }) => outcome)).toEqual(["failed"]);
  });

  test("another conversation is outside the run", async () => {
    const { call } = harness();
    const result = await call(hosted, "notifications_create", {
      ...INPUTS.notifications_create,
      message: "chcv_elsewhere@1.0001",
    });
    expect(result._tag === "Left" && result.left._tag).toBe("OutsideRun");
  });

  test("run undo reverts an ambient receipt once and refuses other steps", async () => {
    const { revert, undone } = harness();
    expect(await revert("links_create", "arcp_1")).toBe("ok");
    expect(undone).toEqual(["arcp_1"]);
    expect(await revert("links_create", "arcp_1")).toBe("NotUndoable");
    expect(await revert("messages_send", "arcp_2")).toBe("NotUndoable");
    expect(await revert("links_create", "not-a-receipt")).toBe("NotUndoable");
  });
});
