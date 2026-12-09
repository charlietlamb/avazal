import { describe, expect, test } from "bun:test";
import { ledgerTriggerLabels } from "@/triggers/ledger-trigger-labels";
import type { Trigger } from "@/triggers/trigger-model";
import { routeNames } from "@/triggers/trigger-routes";
import { NEW_SOURCE } from "@/triggers/when-values";

const fields = {
  routes: routeNames([], [], "personal"),
  when: {
    channel: (id: string) => id,
    person: (value: string) => value,
    repository: (id: string) => id,
  },
};

const lab = (postIn?: Trigger["postIn"]) =>
  ({
    routes: [{ _tag: "Me" }],
    when: { fitsPrompt: false, sources: [NEW_SOURCE.Message] },
    refs: [
      { kind: "channel", id: "C0SHIPPED", label: "shipped", start: 0, end: 8 },
    ],
    ...(postIn === undefined ? {} : { postIn }),
  }) as unknown as Trigger;

describe("ledgerTriggerLabels", () => {
  test("a channel the note only mentions still messages you", () => {
    expect(ledgerTriggerLabels(lab([]), fields).action).toBe("Messages you");
  });

  test("a trigger saved before destinations were stored messages you", () => {
    expect(ledgerTriggerLabels(lab(), fields).action).toBe("Messages you");
  });

  test("the stored destination names the channels it posts in", () => {
    expect(
      ledgerTriggerLabels(lab([{ id: "C0TEAM", name: "team" }]), fields).action
    ).toBe("Posts in #team");
  });
});
