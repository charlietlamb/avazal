import { describe, expect, test } from "bun:test";
import { RunEffects } from "@avazal/agents/services/run-undo";
import type { StoredReceipt } from "@avazal/ambient/repositories/receipt-store";
import { AmbientEffects } from "@avazal/ambient/services/ambient-effects";
import { EffectNotUndoable, ReceiptId } from "@avazal/schema/ambient/effects";
import { LinkId } from "@avazal/schema/ambient/links";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { Effect, Layer } from "effect";
import {
  type AmbientTool,
  linksCreate,
  tasksCreate,
  tasksUpdate,
} from "../../src/ambient/ambient-tools";
import { RunEffectsLive } from "../../src/ambient/run-effects";

const OWNER = { organizationId: "org_tools", userId: "usr_owner" } as Member;

const message = "chcv_tools@1.0001";
const LINEAR = "https://linear.app/acme/issue/ENG-412";

const harness = () => {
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
    updateTask: (_member, _input, origin) => applied(origin.stepKey),
    link: (_member, _input, origin) => applied(origin.stepKey),
    undo: (_member, id) =>
      undone.includes(id)
        ? Effect.fail(new EffectNotUndoable({ message: "Already undone." }))
        : Effect.sync(() => {
            undone.push(id);
          }),
  });

  const apply = <I, E>(tool: AmbientTool<I, E>, input: I, stepKey: string) =>
    Effect.runPromise(
      Effect.flatMap(AmbientEffects, (service) =>
        tool.apply(service)(OWNER, input, { stepKey })
      ).pipe(Effect.either, Effect.provide(effects))
    );

  const revert = (tool: string, ref: string) =>
    Effect.runPromise(
      RunEffects.pipe(
        Effect.flatMap((service) => service.revert(OWNER, { tool, ref })),
        Effect.either,
        Effect.map((result) =>
          result._tag === "Left" ? result.left._tag : "ok"
        ),
        Effect.provide(RunEffectsLive.pipe(Layer.provide(effects)))
      )
    );

  return { apply, revert, byStep, undone };
};

describe("ambient tools", () => {
  test("each undoable tool applies once per step and returns its undo", async () => {
    const { apply, byStep } = harness();
    const cases = [
      apply(
        tasksCreate,
        { list: "chcv_tools/F0BUGS", title: "Export hangs", about: message },
        "s1"
      ),
      apply(linksCreate, { from: message, to: LINEAR, kind: "about" }, "s2"),
      apply(
        tasksUpdate,
        {
          conversationId: ConversationId.make("chcv_tools"),
          listId: ExternalId.make("F0BUGS"),
          itemId: ExternalId.make("Rec1"),
          updates: [{ fieldId: "status", value: { _tag: "Empty" } }],
        },
        "s3"
      ),
    ];
    const results = await Promise.all(cases);
    expect(
      results.map((result) =>
        result._tag === "Right" ? result.right.undo.tool : result.left
      )
    ).toEqual(["tasks_create", "links_create", "tasks_update"]);
    await apply(
      linksCreate,
      { from: message, to: LINEAR, kind: "about" },
      "s2"
    );
    expect(byStep.size).toBe(3);
  });

  test("tasks_create refuses a list that isn't a Slack List", async () => {
    const result = await harness().apply(
      tasksCreate,
      { list: "linear:team:abc", title: "x" },
      "s4"
    );
    expect(result._tag === "Left" && result.left._tag).toBe("EffectRejected");
  });

  test("run undo reverts an ambient receipt once and refuses other steps", async () => {
    const { revert, undone } = harness();
    expect(await revert("tasks_update", "arcp_1")).toBe("ok");
    expect(undone).toEqual(["arcp_1"]);
    expect(await revert("tasks_update", "arcp_1")).toBe("NotUndoable");
    expect(await revert("messages_send", "arcp_2")).toBe("NotUndoable");
    expect(await revert("links_create", "not-a-receipt")).toBe("NotUndoable");
  });
});
