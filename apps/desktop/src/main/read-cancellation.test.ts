import { expect, test } from "bun:test";
import { cancelRead, readController } from "./read-cancellation";

test("cancellation reaches only the requested read", () => {
  const pending = readController("active");
  const unrelated = readController("unrelated");
  cancelRead("active");
  expect(pending.signal.aborted).toBe(true);
  expect(unrelated.signal.aborted).toBe(false);
});

test("cancellation arriving before the protocol request is retained", () => {
  cancelRead("early");
  expect(readController("early").signal.aborted).toBe(true);
});
