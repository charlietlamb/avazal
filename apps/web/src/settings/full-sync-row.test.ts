import { expect, test } from "bun:test";
import { fullSyncRowView } from "./full-sync-row";

test("a signed-in workspace shows On and offers to turn it off", () => {
  const view = fullSyncRowView("ok");
  expect([view.status.label, view.action]).toEqual(["On", "turn_off"]);
});

test("turned off and signed out both read Off and offer to turn it on", () => {
  expect(
    [fullSyncRowView("off"), fullSyncRowView("signed_out")].map((view) => [
      view.status.label,
      view.action,
    ])
  ).toEqual([
    ["Off", "turn_on"],
    ["Off", "turn_on"],
  ]);
});

test("a different Slack account asks to switch", () => {
  expect(fullSyncRowView("account_mismatch").action).toBe("switch");
});

test("an unknown status offers no action while it loads", () => {
  expect(fullSyncRowView(null).action).toBeNull();
});
