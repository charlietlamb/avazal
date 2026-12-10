import { expect, test } from "bun:test";
import { type PushItem, pushMessage } from "../../src/inbox/push/push-message";

const item = (overrides: Partial<PushItem>): PushItem =>
  ({
    ask: "ask_atmn53",
    asker: { actor: "linear:user:ayush", name: "Ayush" },
    place: { source: "generic", name: "ATMN-53" },
    shownAs: "decide",
    title: "Track credit grants and link them to invoice lines",
    ...overrides,
  }) as PushItem;

const pushed = (overrides: Partial<PushItem>) =>
  pushMessage([item(overrides)], "https://avazal.com").event.items[0];

test("an assigned issue states its status instead of asking for a decision", () => {
  const line = pushed({ action: "inProgressIssue" });
  expect(line).toMatchObject({
    who: "Ayush",
    status: "in progress, assigned to you",
  });
  expect(line).not.toHaveProperty("needs");
});

test("an urgent assigned issue says it is urgent", () => {
  expect(pushed({ action: "urgentIssue" })).toMatchObject({
    status: "urgent, assigned to you",
  });
});

test("changes requested on your PR state the fact", () => {
  expect(pushed({ action: "changesRequested" })).toMatchObject({
    status: "requested changes on your PR",
  });
});

test("a person's ask still says what they need", () => {
  expect(pushed({ action: "blocking", shownAs: "reply" })).toMatchObject({
    needs: "a reply from you",
  });
  expect(pushed({ shownAs: "decide" })).toMatchObject({
    needs: "a decision from you",
  });
});
