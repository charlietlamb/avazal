import { describe, expect, test } from "bun:test";
import { chatFacts } from "@avazal/ambient/domain/triggers/facts";
import { matchLabel } from "@avazal/ambient/domain/triggers/match";
import {
  type Candidates,
  NO_CANDIDATES,
} from "@avazal/ambient/services/labels";
import { Probability } from "@avazal/schema/ai/probability";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import {
  type Trigger,
  type TriggerCondition,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { reachesJev } from "../../src/domain/ambient/chat-input";
import {
  asksModel,
  decidedLabel,
  fallbackLabel,
} from "../../src/domain/ambient/label";
import { ambientQuestions } from "../../src/domain/ambient/questions";
import type { ChatArrival } from "../../src/repositories/ambient/chat-arrivals";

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
    when: readonly [TriggerCondition, ...TriggerCondition[]],
    fitsPrompt = false
  ): Trigger => ({
    id: TriggerId.make(`trg_${id}`),
    name: id,
    scope: "team",
    ownerId: "user_a",
    when: whenOf(
      { _tag: "Message", events: ANY, conditions: when },
      fitsPrompt
    ),
    routes: [{ _tag: "Thread", mode: "draft" }],
    agent: null,
    prompt: "Look into it",
    enabled: true,
    paused: null,
    lastRunAt: null,
    sensitivity: "standard",
    suggested: false,
  });

  const candidates: Candidates = {
    prompts: [],
    topics: ["checkout", "billing"],
    triggers: [
      trigger("one", [about("checkout")]),
      trigger("two", [about("checkout"), about("billing")]),
      trigger("three", [
        { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
      ]),
    ],
  };

  test("keeps every answer, keyed by trigger, and gates the label type by the policy", () => {
    const decided = decidedLabel(ref, decision, candidates);
    expect(decided.label.type).toBe("other");
    expect(decided.label.typeP).toBe(p(0.55));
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

describe("a trigger's own words", () => {
  const words = "when someone in #support reports a bug, draft a reply";
  const base = {
    model: "jev-test",
    answers: {
      message_type: {
        choice: "bug" as const,
        probabilities: {
          bug: p(0.9),
          question: p(0.04),
          request: p(0.02),
          feature_request: p(0.02),
          other: p(0.02),
        },
      },
      is_incident: p(0.1),
      asks_action: p(0.5),
    },
  };
  const trigger = (
    id: string,
    when: readonly [TriggerCondition, ...TriggerCondition[]],
    fitsPrompt = false
  ): Trigger => ({
    id: TriggerId.make(`trg_${id}`),
    name: id,
    scope: "team",
    ownerId: "user_a",
    when: whenOf(
      { _tag: "Message", events: ANY, conditions: when },
      fitsPrompt
    ),
    routes: [{ _tag: "Thread", mode: "draft" }],
    agent: { _tag: "Avazal" },
    prompt: words,
    enabled: true,
    paused: null,
    lastRunAt: null,
    sensitivity: "standard",
    suggested: false,
  });
  const where: TriggerCondition = {
    fieldId: "where",
    op: { _tag: "Is", values: ["chcv_a"] },
  };
  const topic: TriggerCondition = {
    fieldId: "about",
    op: { _tag: "Contains", text: "checkout" },
  };
  const candidates: Candidates = {
    prompts: [words],
    topics: ["checkout"],
    triggers: [
      trigger("words", [where], true),
      trigger("both", [where, topic], true),
      trigger("topic", [where, topic]),
      trigger("place", [where]),
    ],
  };
  const answered = (about_1: number, prompt_1: number) =>
    decidedLabel(
      ref,
      { ...base, answers: { ...base.answers, about_1, prompt_1 } },
      candidates
    ).answers?.about;

  test("asks one distinct question per prompt and leaves the topic wording alone", () => {
    const questions: Record<string, unknown> = ambientQuestions(
      ["checkout"],
      [words]
    );
    expect(JSON.stringify(questions.prompt_1)).toContain(
      "Would this rule want to act"
    );
    expect(JSON.stringify(questions.prompt_1)).toContain(words);
    expect(JSON.stringify(questions.about_1)).toContain(
      "Is the newest message about this topic"
    );
    expect(Object.keys(ambientQuestions(["checkout"]))).not.toContain(
      "prompt_1"
    );
  });

  test("a prompt-only trigger takes its prompt's answer, a mixed one the lowest of all", () => {
    expect(answered(0.7, 0.95)).toEqual({
      trg_words: p(0.95),
      trg_both: p(0.7),
      trg_topic: p(0.7),
    });
    expect(answered(0.98, 0.2)).toEqual({
      trg_words: p(0.2),
      trg_both: p(0.2),
      trg_topic: p(0.98),
    });
  });

  test("an unanswered prompt leaves its trigger unscored", () => {
    const decided = decidedLabel(
      ref,
      { ...base, answers: { ...base.answers, about_1: 0.9 } },
      candidates
    );
    expect(decided.answers?.about).toEqual({ trg_topic: p(0.9) });
  });

  const arrival = (text: string, ownApp = false): ChatArrival => ({
    author: { memberId: "U_a", groupIds: [], orgId: null, kind: "teammate" },
    edited: false,
    files: false,
    mentioned: [],
    ownApp,
    place: {
      conversationId: "chcv_a",
      direct: false,
      shared: false,
      kind: "channel",
    },
    sentAt: new Date(0),
    text,
    threadId: "2.0",
    urls: [],
  });

  const facts = chatFacts(
    { conversationId: "chcv_a", direct: false, shared: false },
    { memberId: "U_a", groupIds: [], orgId: null, kind: "teammate" }
  );

  test.each([
    ["a short message", arrival("ok")],
    ["an emoji-only message", arrival("shipped 🚀")],
    ["our own app's post", arrival("deploy finished for the web app", true)],
  ] as const)("a where-only trigger fires on %s, which never reaches Jev", (_name, found) => {
    const place = trigger("place", [where]);
    expect(reachesJev(found, "2.0")).toBe(false);
    const { label, answers } = decidedLabel(ref, undefined, {
      ...candidates,
      triggers: [place],
    });
    expect(matchLabel([place], label, answers, facts)).toEqual([place]);
  });

  test("a where-only trigger fires on a short thread reply and on a fallback label", () => {
    const place = trigger("place", [where]);
    expect(reachesJev(arrival("done"), "1.0")).toBe(true);
    expect(matchLabel([place], fallbackLabel(ref), undefined, facts)).toEqual([
      place,
    ]);
  });

  test("a trigger judging its words does not fire on a fallback label", () => {
    const fits = trigger("fits", [where], true);
    expect(matchLabel([fits], fallbackLabel(ref), undefined, facts)).toEqual(
      []
    );
  });
});
