import { describe, expect, test } from "bun:test";
import { AgentCredentialId } from "@avazal/schema/agents/runs/ids";
import type { TriggerCondition } from "@avazal/schema/ambient/triggers/trigger";
import { Schema } from "effect";
import {
  draftOf,
  newValues,
  type TriggerValues,
} from "@/triggers/trigger-draft";

const BUG: TriggerCondition = {
  fieldId: "type",
  op: { _tag: "Is", values: ["bug"] },
};

const PICK = {
  credentialId: Schema.decodeSync(AgentCredentialId)("acred_test"),
  targetId: null,
};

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

  test("a new trigger starts on weekdays at 9:00", () => {
    expect(newValues("personal").schedule).toEqual({
      at: "09:00",
      days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
      reads: [],
    });
  });
});
