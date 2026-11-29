import { expect, test } from "bun:test";
import { Schema } from "effect";
import { RunSelection, StartRunDraft } from "./run-selection";

test("selection supports cloud credentials and device folders", () => {
  expect(
    Schema.is(RunSelection)({ connectionId: "acred_cloud", targetId: null })
  ).toBe(true);
  expect(
    Schema.is(RunSelection)({
      deviceId: "adev_mac",
      harness: "codex",
      folderId: "f1",
    })
  ).toBe(true);
  for (const input of [
    {},
    { deviceId: "not-a-device", harness: "codex", folderId: "f1" },
    { deviceId: "adev_mac", harness: "devin", folderId: "f1" },
  ]) {
    expect(Schema.is(RunSelection)(input)).toBe(false);
  }
});

test("start payload preserves validation for both destinations", () => {
  const fields = { prompt: "Review", source: { _tag: "Direct" }, bound: false };
  expect(
    Schema.is(StartRunDraft)({
      ...fields,
      connectionId: "acred_cloud",
      targetId: null,
    })
  ).toBe(true);
  expect(
    Schema.is(StartRunDraft)({
      ...fields,
      deviceId: "adev_mac",
      harness: "claude",
      folderId: "f1",
    })
  ).toBe(true);
  expect(
    Schema.is(StartRunDraft)({
      ...fields,
      prompt: "",
      deviceId: "adev_mac",
      harness: "claude",
      folderId: "f1",
    })
  ).toBe(false);
});
