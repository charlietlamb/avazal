import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { DeviceReport, DeviceRunDraft, deviceOnline } from "./devices";

describe("devices", () => {
  test("online expires after 90 seconds", () => {
    expect(deviceOnline(new Date(0), 89_999)).toBe(true);
    expect(deviceOnline(new Date(0), 90_000)).toBe(false);
  });
  test("an empty device report is valid", () => {
    expect(
      Schema.is(DeviceReport)({ name: "My computer", agents: [], folders: [] })
    ).toBe(true);
  });
  test("does not accept folder paths or unsupported harnesses", () => {
    expect(
      Schema.is(DeviceReport)({
        name: "Mac",
        agents: [],
        folders: [{ id: "/home/me/project", label: "project" }],
      })
    ).toBe(false);
    expect(
      Schema.is(DeviceReport)({
        name: "Mac",
        agents: [{ harness: "devin", label: "Devin" }],
        folders: [],
      })
    ).toBe(false);
  });
  test("reuses prompt validation", () => {
    expect(
      Schema.is(DeviceRunDraft)({
        harness: "claude",
        folderId: "project",
        prompt: "",
        source: { _tag: "Direct" },
        bound: false,
      })
    ).toBe(false);
  });
});
