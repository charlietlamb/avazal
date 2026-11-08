import { expect, test } from "bun:test";
import { Effect } from "effect";
import { isKeyDestroyed, isKeyFailure } from "../../src/worker/key-defect";

const fiberFailure = (defect: unknown) => {
  try {
    Effect.runSync(Effect.die(defect));
  } catch (failure) {
    return failure;
  }
  return;
};

test("isKeyFailure matches key and open failures, also inside a fiber failure", () => {
  for (const tag of ["KeyDestroyed", "KeyUnavailable", "OpenError"]) {
    expect(isKeyFailure({ _tag: tag })).toBe(true);
    expect(isKeyFailure(fiberFailure({ _tag: tag }))).toBe(true);
  }
});

test("isKeyFailure leaves other defects alone", () => {
  expect(isKeyFailure(new Error("pool exhausted"))).toBe(false);
  expect(isKeyFailure({ _tag: "ParseError" })).toBe(false);
  expect(isKeyFailure(fiberFailure(new Error("bug")))).toBe(false);
});

test("isKeyDestroyed matches only destroyed keys", () => {
  expect(isKeyDestroyed(fiberFailure({ _tag: "KeyDestroyed" }))).toBe(true);
  expect(isKeyDestroyed({ _tag: "KeyUnavailable" })).toBe(false);
});
