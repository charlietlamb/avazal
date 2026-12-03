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
import { matchesFilter } from "@avazal/schema/filters/matches-filter";
import { assertProperty } from "@avazal/testing/property/runs";
import { FastCheck } from "effect";
import { chatFacts } from "../src/domain/triggers/facts";
import {
  matchLabel,
  matchTrigger,
  prefilter,
  type TriggerFacts,
  type TriggerSubject,
} from "../src/domain/triggers/match";

const PLACES = ["chcv_support", "chcv_random", "chcv_dm", "@dms"];
const PEOPLE = ["member:U_priya", "member:U_sam", "team:S_eng"];
const TYPES = ["bug", "question"] as const;

const condition: FastCheck.Arbitrary<TriggerCondition> = FastCheck.oneof(
  FastCheck.record({
    fieldId: FastCheck.constant("where" as const),
    op: FastCheck.record({
      _tag: FastCheck.constantFrom("Is" as const, "IsNot" as const),
      values: FastCheck.subarray(PLACES, { minLength: 1 }),
    }),
  }),
  FastCheck.record({
    fieldId: FastCheck.constant("from" as const),
    op: FastCheck.record({
      _tag: FastCheck.constantFrom("Is" as const, "IsNot" as const),
      values: FastCheck.subarray(PEOPLE, { minLength: 1 }),
    }),
  }),
  FastCheck.record({
    fieldId: FastCheck.constant("type" as const),
    op: FastCheck.record({
      _tag: FastCheck.constant("Is" as const),
      values: FastCheck.subarray([...TYPES], { minLength: 1 }),
    }),
  })
);

const conditions = FastCheck.array(condition, {
  minLength: 1,
  maxLength: 4,
}).map((items) => items as [TriggerCondition, ...TriggerCondition[]]);

const triggerOf = (
  scope: Trigger["scope"],
  when: readonly [TriggerCondition, ...TriggerCondition[]]
): Trigger => ({
  id: "trg_property" as TriggerId,
  name: "Property",
  scope,
  ownerId: "user_a",
  when: whenOf({ _tag: "Message", events: ANY, conditions: when }),
  routes: [{ _tag: "Thread", mode: "draft" }],
  agent: {
    _tag: "Connected",
    connectionId: "acred_a" as AgentConnectionId,
    targetId: null,
  },
  prompt: "Look",
  enabled: true,
  paused: null,
  lastRunAt: null,
  sensitivity: "standard",
  suggested: false,
});

const factsOf = (direct: boolean) =>
  FastCheck.record({
    conversationId: FastCheck.constantFrom(...PLACES.slice(0, 3)),
    shared: FastCheck.boolean(),
    memberId: FastCheck.constantFrom("U_priya", "U_sam"),
    grouped: FastCheck.boolean(),
  }).map(({ conversationId, shared, memberId, grouped }) =>
    chatFacts(
      { conversationId, direct, shared },
      {
        memberId,
        groupIds: grouped ? ["S_eng"] : [],
        orgId: null,
        kind: "teammate",
      }
    )
  );

const labelOf = FastCheck.constantFrom(...TYPES).map(
  (type): Classification => ({
    message: { source: "chat", conversationId: "chcv_any", id: "1.0" },
    type,
    typeP: Probability.make(1),
    source: "jev",
    policyVersion: AMBIENT_POLICY_VERSION,
  })
);

const subjectOf = (
  label: Classification,
  facts: TriggerFacts
): TriggerSubject & TriggerFacts => ({
  ...facts,
  type: [{ id: label.type, label: label.type }],
  priority: [],

  about: [],
});

const holdsOver =
  (keys: Partial<TriggerSubject>) =>
  ({ fieldId, op }: TriggerCondition) => {
    const found = keys[fieldId];
    return found === undefined || matchesFilter(op, found);
  };

const expected = (
  when: readonly TriggerCondition[],
  label: Classification,
  facts: TriggerFacts
) => when.every(holdsOver(subjectOf(label, facts)));

describe("BD-011 scope at match time", () => {
  test("a team trigger never matches a DM or group DM, whatever its where says", () => {
    assertProperty(
      FastCheck.property(
        conditions,
        factsOf(true),
        labelOf,
        (when, facts, label) => {
          const team = triggerOf("team", when);
          expect(prefilter([team], facts)).toEqual([]);
          expect(matchLabel([team], label, undefined, facts)).toEqual([]);
          expect(matchTrigger(team, subjectOf(label, facts))).toBe(false);
        }
      )
    );
  });

  test("a personal trigger matches exactly when its conditions hold, DM or not", () => {
    assertProperty(
      FastCheck.property(
        conditions,
        FastCheck.boolean().chain(factsOf),
        labelOf,
        (when, facts, label) => {
          const personal = triggerOf("personal", when);
          expect(
            matchLabel([personal], label, undefined, facts).length === 1
          ).toBe(expected(when, label, facts));
          expect(prefilter([personal], facts).length === 1).toBe(
            when.every(holdsOver(facts))
          );
        }
      )
    );
  });

  test("outside DMs a team trigger matches exactly as before", () => {
    assertProperty(
      FastCheck.property(
        conditions,
        factsOf(false),
        labelOf,
        (when, facts, label) => {
          const team = triggerOf("team", when);
          expect(matchLabel([team], label, undefined, facts).length === 1).toBe(
            expected(when, label, facts)
          );
          expect(prefilter([team], facts).length === 1).toBe(
            when.every(holdsOver(facts))
          );
        }
      )
    );
  });
});
