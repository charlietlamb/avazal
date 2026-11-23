import { expect, test } from "bun:test";
import { messageSearchLocalState } from "@/components/tasks/messages/message-search-local-state";

test("known conversation local failures use the remote resolver on web", () => {
  expect(
    messageSearchLocalState({
      failed: true,
      importable: false,
      importing: false,
    })
  ).toBe("remote");
});

test("desktop import can finish before falling back to the remote resolver", () => {
  expect(
    messageSearchLocalState({ failed: true, importable: true, importing: true })
  ).toBe("loading");
  expect(
    messageSearchLocalState({
      failed: true,
      importable: true,
      importing: false,
    })
  ).toBe("remote");
  expect(
    messageSearchLocalState({
      failed: false,
      importable: false,
      importing: false,
    })
  ).toBe("loading");
});
