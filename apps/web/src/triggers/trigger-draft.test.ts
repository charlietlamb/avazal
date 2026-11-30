import { describe, expect, test } from "bun:test";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import type {
  Trigger,
  TriggerCondition,
  TriggerWhen,
} from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { toConversationId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import {
  draftOf,
  newValues,
  type TriggerValues,
  valuesOf,
  withScope,
} from "@/triggers/trigger-draft";

const BUG: TriggerCondition = {
  fieldId: "type",
  op: { _tag: "Is", values: ["bug"] },
};

const PICK = {
  connectionId: Schema.decodeSync(AgentConnectionId)("acred_test"),
  targetId: null,
};

const SHARED = Schema.decodeSync(AgentConnectionId)("acred_team");

const IN_DMS_OR_SUPPORT: TriggerCondition = {
  fieldId: "where",
  op: { _tag: "Is", values: ["@dms", "chcv_support", "@email"] },
};

const IN_DMS: TriggerCondition = {
  fieldId: "where",
  op: { _tag: "Is", values: ["@dms"] },
};

const stored = (when: TriggerWhen): Trigger => ({
  agent: { _tag: "Connected", ...PICK },
  enabled: true,
  id: Schema.decodeSync(TriggerId)("trg_weekly"),
  lastRunAt: null,
  sensitivity: "standard",
  suggested: false,
  name: "Weekly bugs",
  ownerId: "user_owner",
  paused: null,
  prompt: "Summarise the bugs.",
  routes: [],
  scope: "personal",
  when,
});

const ENG = toConversationId("chcv_eng");

const filled = (values: Partial<TriggerValues>): TriggerValues => ({
  ...newValues("personal"),
  agent: PICK,
  name: "Weekly bugs",
  prompt: "Summarise the bugs.",
  ...values,
});

describe("draftOf", () => {
  test("a message rule saves its complete conditions", () => {
    const draft = draftOf(filled({ conditions: [BUG] }));
    expect(draft?.when).toEqual({ _tag: "Message", conditions: [BUG] });
  });

  test("a schedule saves days, time and reads, and drops the message conditions", () => {
    const draft = draftOf(
      filled({
        conditions: [BUG],
        kind: "schedule",
        schedule: { at: "16:00", days: ["friday"], reads: [] },
      })
    );
    expect(draft?.when).toEqual({
      _tag: "Schedule",
      at: "16:00",
      days: ["friday"],
      reads: [],
    });
  });

  test("a schedule with no days isn't ready to save", () => {
    expect(
      draftOf(
        filled({
          kind: "schedule",
          schedule: { at: "09:00", days: [], reads: [] },
        })
      )
    ).toBeNull();
  });

  test("a team trigger watching DMs or email isn't ready to save", () => {
    expect(
      draftOf(filled({ conditions: [IN_DMS_OR_SUPPORT], scope: "team" }))
    ).toBeNull();
  });

  test("a new message trigger reports as a draft in the thread", () => {
    expect(draftOf(filled({ conditions: [BUG] }))?.routes).toEqual([
      { _tag: "Thread", mode: "draft" },
    ]);
  });

  test("SC-27 switching a message rule with Drafts in the thread to a schedule saves no Thread route", () => {
    const draft = draftOf(
      filled({
        kind: "schedule",
        routes: [
          { _tag: "Thread", mode: "draft" },
          { _tag: "Channel", conversationId: ENG, mode: "post" },
        ],
      })
    );
    expect(draft?.routes).toEqual([
      { _tag: "Channel", conversationId: ENG, mode: "post" },
    ]);
  });

  test("a new trigger starts on weekdays at 9:00", () => {
    expect(newValues("personal").schedule).toEqual({
      at: "09:00",
      days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
      reads: [],
    });
  });
});

describe("withScope", () => {
  test("switching to Team clears a personal key, so the draft isn't ready", () => {
    const team = withScope(filled({ conditions: [BUG] }), "team", [SHARED]);
    expect(team.agent).toBeNull();
    expect(draftOf(team)).toBeNull();
  });

  test("switching to Team keeps a team key", () => {
    const pick = { connectionId: SHARED, targetId: null };
    const team = withScope(filled({ agent: pick, conditions: [BUG] }), "team", [
      SHARED,
    ]);
    expect(team.agent).toEqual(pick);
    expect(draftOf(team)?.scope).toBe("team");
  });

  test("switching to Team drops DMs and email but keeps channels and other conditions", () => {
    const team = withScope(
      filled({ conditions: [BUG, IN_DMS_OR_SUPPORT, IN_DMS] }),
      "team",
      [PICK.connectionId]
    );
    expect(team.conditions).toEqual([
      BUG,
      { fieldId: "where", op: { _tag: "Is", values: ["chcv_support"] } },
    ]);
    expect(draftOf(team)?.scope).toBe("team");
  });

  test("switching to Just you keeps the agent and every condition", () => {
    const values = filled({ conditions: [BUG, IN_DMS], scope: "team" });
    expect(withScope(values, "personal", [])).toEqual({
      ...values,
      scope: "personal",
    });
  });
});

describe("valuesOf", () => {
  test("a stored message rule opens with its conditions and round-trips", () => {
    const values = valuesOf(stored({ _tag: "Message", conditions: [BUG] }));
    expect(values.kind).toBe("message");
    expect(draftOf(values)?.when).toEqual({
      _tag: "Message",
      conditions: [BUG],
    });
  });

  test("a stored schedule opens with its days, time and reads and round-trips", () => {
    const when: TriggerWhen = {
      _tag: "Schedule",
      at: "16:00",
      days: ["friday"],
      reads: [toConversationId("chcv_triage")],
    };
    const values = valuesOf(stored(when));
    expect(values.kind).toBe("schedule");
    expect(values.conditions).toEqual([]);
    expect(draftOf(values)?.when).toEqual(when);
  });
});
