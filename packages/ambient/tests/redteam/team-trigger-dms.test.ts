import { describe, expect, test } from "bun:test";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { Probability } from "@avazal/schema/ai/probability";
import {
  AMBIENT_POLICY_VERSION,
  type Classification,
} from "@avazal/schema/ambient/classification";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import {
  type Trigger,
  type TriggerCondition,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { chatFacts } from "../../src/domain/triggers/facts";
import {
  aboutTopics,
  matchLabel,
  prefilter,
} from "../../src/domain/triggers/match";

const bug: TriggerCondition = {
  fieldId: "type",
  op: { _tag: "Is", values: ["bug"] },
};

const notRandom: TriggerCondition = {
  fieldId: "where",
  op: { _tag: "IsNot", values: ["chcv_random"] },
};

const trigger = (
  scope: Trigger["scope"],
  conditions: readonly [TriggerCondition, ...TriggerCondition[]]
): Trigger => ({
  id: "trg_redteam" as TriggerId,
  name: "Bugs",
  scope,
  ownerId: "user_admin",
  when: whenOf({ _tag: "Message", events: ANY, conditions }),
  routes: [{ _tag: "Thread", mode: "draft" }],
  agent: {
    _tag: "Connected",
    connectionId: "acred_a" as AgentConnectionId,
    targetId: null,
  },
  prompt: "Find the cause",
  enabled: true,
  paused: null,
  lastRunAt: null,
  sensitivity: "standard",
  suggested: false,
});

const dmLabel: Classification = {
  message: { source: "chat", conversationId: "chcv_dm", id: "1.0" },
  type: "bug",
  typeP: Probability.make(0.9),
  source: "jev",
  policyVersion: AMBIENT_POLICY_VERSION,
};

const dmFacts = chatFacts(
  { conversationId: "chcv_dm", direct: true, shared: false },
  { memberId: "U_priya", groupIds: [], orgId: null, kind: "teammate" }
);

const teamCases = [
  ["with no where condition", [bug]],
  ["with where IsNot a channel", [bug, notRandom]],
] as const;

describe("red team BD-011: a team trigger never watches DMs", () => {
  test.each(
    teamCases
  )("prefilter drops a team trigger %s for a DM", (_name, conditions) => {
    expect(prefilter([trigger("team", conditions)], dmFacts)).toEqual([]);
  });

  test.each(
    teamCases
  )("matchLabel drops a team trigger %s for a DM", (_name, conditions) => {
    expect(
      matchLabel([trigger("team", conditions)], dmLabel, undefined, dmFacts)
    ).toEqual([]);
  });

  test("Jev is never asked a team trigger's about topics for a DM", () => {
    const billing: TriggerCondition = {
      fieldId: "about",
      op: { _tag: "Contains", text: "billing" },
    };
    const team = trigger("team", [billing]);
    const personal = {
      ...trigger("personal", [billing]),
      id: "trg_mine" as TriggerId,
    };
    expect(aboutTopics(prefilter([team], dmFacts))).toEqual([]);
    expect(aboutTopics(prefilter([team, personal], dmFacts))).toEqual([
      "billing",
    ]);
  });

  test("a personal trigger still matches its owner's DM", () => {
    const personal = trigger("personal", [bug]);
    expect(matchLabel([personal], dmLabel, undefined, dmFacts)).toEqual([
      personal,
    ]);
  });
});
