import { describe, expect, test } from "bun:test";
import { KEY_HARNESS_NAMES, KEY_HARNESSES, recogniseKey } from "./catalog";

describe("key harnesses", () => {
  test("lists every vendor that takes an API key, without the scripted one", () => {
    expect(KEY_HARNESSES).toEqual(["capy", "cursor", "devin", "claude"]);
    expect(KEY_HARNESS_NAMES).toBe("Capy, Cursor, Devin or Claude Code");
  });

  test("recognises a key by its vendor prefix", () => {
    expect(recogniseKey("capy_abc")).toBe("capy");
    expect(recogniseKey("key_abc")).toBe("cursor");
    expect(recogniseKey("cog_abc")).toBe("devin");
    expect(recogniseKey("sk-ant-abc")).toBe("claude");
    expect(recogniseKey("sk-proj-abc")).toBeNull();
  });
});
