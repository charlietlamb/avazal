import { describe, expect, test } from "bun:test";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { TriggerReconnect } from "@/components/triggers/table/trigger-reconnect";
import { rowActionOf } from "@/components/triggers/table/trigger-row-action";
import { TriggerTurnOn } from "@/components/triggers/table/trigger-turn-on";
import type { TriggerMeta } from "@/triggers/use-trigger-meta";

const SINCE = new Date("2026-11-29T09:00:00Z");

const base: Trigger = {
  id: "trg_a" as TriggerId,
  name: "Bugs to Claude Code",
  scope: "personal",
  ownerId: "u_1",
  when: {
    _tag: "Message",
    conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
  },
  routes: [],
  agent: null,
  prompt: "Find it",
  enabled: true,
  paused: null,
  lastRunAt: null,
  sensitivity: "standard",
  suggested: false,
};

const meta = (canEdit: boolean) =>
  ({ canEdit: () => canEdit }) as never as TriggerMeta;

const actionOf = (trigger: Trigger, canEdit = true) =>
  rowActionOf(meta(canEdit), trigger)?.type ?? null;

describe("trigger row action", () => {
  test("offers Turn on for a suggested rule", () => {
    expect(actionOf({ ...base, enabled: false, suggested: true })).toBe(
      TriggerTurnOn
    );
  });

  test("offers Reconnect when the key is broken", () => {
    expect(
      actionOf({
        ...base,
        paused: { reason: "key_broken", until: null, since: SINCE },
      })
    ).toBe(TriggerReconnect);
  });

  test("shows nothing for an on rule, your own off rule, or one you can't edit", () => {
    expect(actionOf(base)).toBeNull();
    expect(actionOf({ ...base, enabled: false })).toBeNull();
    expect(
      actionOf({ ...base, enabled: false, suggested: true }, false)
    ).toBeNull();
  });
});
