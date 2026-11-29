import { describe, expect, test } from "bun:test";
import {
  type Candidates,
  NO_CANDIDATES,
} from "@avazal/ambient/services/labels";
import { Probability } from "@avazal/schema/ai/probability";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import type {
  Trigger,
  TriggerCondition,
} from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { asksModel, decidedLabel } from "../../src/domain/ambient/label";

const ref: MessageRef = {
  source: "chat",
  conversationId: "chcv_a",
  id: "1.0",
};

const p = Probability.make;

describe("which messages reach Jev", () => {
  test.each([
    ["JV-04: 'any update' in a DM", "any update", true, true],
    ["a short thread reply", "done, merged", true, true],
    ["'eta?' anywhere", "eta?", false, true],
    ["four words anywhere", "can someone look here", false, true],
    ["a short top-level channel message", "any update", false, false],
    ["an emoji-only DM", ":+1: 🎉", true, false],
  ] as const)("%s", (_name, text, conversational, expected) => {
    expect(asksModel(text, conversational)).toBe(expected);
  });
});

describe("decided labels", () => {
  const decision = {
    model: "jev-test",
    answers: {
      message_type: {
        choice: "question" as const,
        probabilities: {
          bug: p(0.1),
          question: p(0.55),
          request: p(0.25),
          feature_request: p(0.05),
          other: p(0.05),
        },
      },
      is_incident: p(0.1),
      asks_action: p(0.82),
      about_1: 0.81,
      about_2: 0.4,
    },
  };

  const about = (text: string): TriggerCondition => ({
    fieldId: "about",
    op: { _tag: "Contains", text },
  });

  const trigger = (
    id: string,
    when: readonly [TriggerCondition, ...TriggerCondition[]]
  ): Trigger => ({
    id: TriggerId.make(`trg_${id}`),
    name: id,
    scope: "team",
    ownerId: "user_a",
    when: { _tag: "Message", conditions: when },
    routes: [{ _tag: "Thread", mode: "draft" }],
    agent: null,
    prompt: "Look into it",
    enabled: true,
    paused: null,
    lastRunAt: null,
    suggested: false,
  });

  const candidates: Candidates = {
    topics: ["checkout", "billing"],
    triggers: [
      trigger("one", [about("checkout")]),
      trigger("two", [about("checkout"), about("billing")]),
      trigger("three", [
        { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
      ]),
    ],
  };

  test("keeps every answer, keyed by trigger, and gates type and topics by the policy", () => {
    const decided = decidedLabel(ref, decision, candidates);
    expect(decided.label.type).toBe("other");
    expect(decided.label.typeP).toBe(p(0.55));
    expect(decided.about).toEqual(["checkout"]);
    expect(decided.answers).toEqual({
      messageType: decision.answers.message_type.probabilities,
      about: { trg_one: p(0.81), trg_two: p(0.4) },
    });
  });

  test("stored answers never carry topic text", () => {
    const stored = JSON.stringify(
      decidedLabel(ref, decision, candidates).answers
    );
    expect(stored).not.toContain("checkout");
    expect(stored).not.toContain("billing");
  });

  test("JV-05: labels carry the current policy version", () => {
    expect(decidedLabel(ref, decision, NO_CANDIDATES).label.policyVersion).toBe(
      DEFAULT_AMBIENT_POLICY.version
    );
    expect(
      decidedLabel(ref, undefined, NO_CANDIDATES).label.policyVersion
    ).toBe(DEFAULT_AMBIENT_POLICY.version);
    expect(decidedLabel(ref, undefined, NO_CANDIDATES).answers).toBeUndefined();
  });
});
