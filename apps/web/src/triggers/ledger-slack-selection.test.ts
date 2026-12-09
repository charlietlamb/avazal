import { describe, expect, test } from "bun:test";
import { MAX_SELECTED } from "@avazal/triggers/schema/selection";
import { canToggleLedgerChannel } from "./ledger-slack-selection";
import { ledgerWhenLabel, type WhenNames } from "./when-labels";
import { NEW_SOURCE, withPicks } from "./when-values";

const names: WhenNames = {
  channel: (id) => id,
  person: (id) => id,
  repository: (id) => id,
};

const label = (...ids: string[]) =>
  ledgerWhenLabel(
    { sources: [withPicks(NEW_SOURCE.Message, "where", ids)] },
    names
  );

describe("Ledger Slack picker", () => {
  test("keeps the last explicit channel checked until the scope is changed deliberately", () => {
    expect(canToggleLedgerChannel([], "shipped")).toBe(true);
    expect(canToggleLedgerChannel(["shipped"], "shipped")).toBe(false);
    expect(canToggleLedgerChannel(["shipped"], "support")).toBe(true);
    expect(canToggleLedgerChannel(["shipped", "support"], "shipped")).toBe(
      true
    );
  });

  test("allows at most 50 channels and permits removing a channel at the limit", () => {
    const picked = Array.from(
      { length: MAX_SELECTED },
      (_, index) => `C${index}`
    );

    expect(canToggleLedgerChannel(picked.slice(1), "new")).toBe(true);
    expect(canToggleLedgerChannel(picked, "new")).toBe(false);
    expect(canToggleLedgerChannel(picked, "C0")).toBe(true);
  });

  test("summarizes any, one, and many channels without listing every name", () => {
    expect(label()).toBe("Messages in any channel");
    expect(label("shipped")).toBe("Messages in #shipped");
    expect(label("shipped", "support")).toBe("Messages in 2 channels");
  });
});
