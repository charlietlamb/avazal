import { describe, expect, test } from "bun:test";
import type { AgentCredentialId } from "@avazal/schema/agents/runs/ids";
import type {
  Trigger,
  TriggerCondition,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import {
  aboutTopics,
  matchTrigger,
  prefilter,
  type TriggerSubject,
} from "../src/domain/triggers/match";

const is = (
  fieldId: TriggerCondition["fieldId"],
  ...values: string[]
): TriggerCondition => ({ fieldId, op: { _tag: "Is", values } });

const about = (text: string): TriggerCondition => ({
  fieldId: "about",
  op: { _tag: "Contains", text },
});

const makeTrigger = (
  when: readonly [TriggerCondition, ...TriggerCondition[]],
  overrides: Partial<Trigger> = {}
): Trigger => ({
  id: "trg_test" as TriggerId,
  name: "Bugs",
  scope: "team",
  ownerId: "user_a",
  when,
  agent: { credentialId: "acred_a" as AgentCredentialId, targetId: null },
  prompt: "Find the cause",
  enabled: true,
  paused: null,
  lastRunAt: null,
  ...overrides,
});

const key = (id: string) => ({ id, label: id });

const subject = (parts: Partial<TriggerSubject> = {}): TriggerSubject => ({
  type: [key("bug")],
  priority: [key("urgent")],
  label: [],
  about: [],
  where: [key("C_support")],
  from: [key("member:U_priya"), key("team:S_eng")],
  ...parts,
});

describe("matchTrigger", () => {
  test.each([
    ["type", is("type", "bug"), true],
    ["type miss", is("type", "question"), false],
    ["priority", is("priority", "urgent", "attention"), true],
    ["label", is("label", "lbl_billing"), false],
    ["channel", is("where", "C_support"), true],
    ["channel miss", is("where", "C_random"), false],
    [
      "not a channel",
      { fieldId: "where", op: { _tag: "IsNot", values: ["C_support"] } },
      false,
    ],
    ["person", is("from", "member:U_priya"), true],
    ["team", is("from", "team:S_eng"), true],
    ["person miss", is("from", "member:U_sam"), false],
    ["about", about("billing"), false],
  ] as const)("%s", (_name, condition, expected) => {
    expect(matchTrigger(makeTrigger([condition]), subject())).toBe(expected);
  });

  test("matches a custom label and an answered about", () => {
    const matching = subject({
      label: [key("lbl_billing")],
      about: [key("billing outage")],
    });
    expect(
      matchTrigger(
        makeTrigger([is("label", "lbl_billing"), about("Billing outage")]),
        matching
      )
    ).toBe(true);
  });

  test("ANDs every condition", () => {
    const trigger = makeTrigger([is("type", "bug"), is("where", "C_random")]);
    expect(matchTrigger(trigger, subject())).toBe(false);
  });

  test("a disabled, paused or agentless trigger never matches", () => {
    const when = [is("type", "bug")] as const;
    for (const overrides of [
      { enabled: false },
      { paused: { reason: "daily_limit", until: null, since: new Date(0) } },
      { agent: null },
    ] satisfies Partial<Trigger>[]) {
      expect(matchTrigger(makeTrigger(when, overrides), subject())).toBe(false);
    }
  });
});

describe("prefilter", () => {
  test("keeps live triggers whose where and from hold, ignoring the label", () => {
    const support = makeTrigger([
      is("type", "question"),
      is("where", "C_support"),
    ]);
    const random = makeTrigger([is("where", "C_random")]);
    const off = makeTrigger([is("where", "C_support")], { enabled: false });
    const facts = { where: subject().where, from: subject().from };
    expect(prefilter([support, random, off], facts)).toEqual([support]);
  });
});

describe("aboutTopics", () => {
  test("asks each topic once, up to the cap", () => {
    const triggers = [
      makeTrigger([about("billing"), about("refunds")]),
      makeTrigger([about("billing "), about("outages")]),
    ];
    expect(aboutTopics(triggers, 2)).toEqual(["billing", "refunds"]);
  });
});
