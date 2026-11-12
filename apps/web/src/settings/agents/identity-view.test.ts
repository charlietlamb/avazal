import { describe, expect, test } from "bun:test";
import { handleFrom } from "@/settings/agents/identity-view";

describe("handleFrom", () => {
  test.each([
    ["Claude", "claude"],
    ["Grok Bot", "grok-bot"],
    ["  Release Captain!! ", "release-captain"],
    ["42 Agent", "agent"],
  ])("%s becomes %s", (name, handle) => {
    expect(handleFrom(name)).toBe(handle);
  });
});
