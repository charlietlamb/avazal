import { describe, expect, test } from "bun:test";
import { personaParams } from "./post-params";

describe("personaParams", () => {
  test("a member post carries no persona", () => {
    expect(personaParams(undefined)).toEqual({});
  });

  test("a persona sets the Slack username and icon", () => {
    expect(
      personaParams({
        name: "Claude",
        handle: "claude",
        avatarUrl: "https://cdn.test/c.png",
        instructions: "",
      })
    ).toEqual({ username: "Claude", icon_url: "https://cdn.test/c.png" });
  });

  test("a persona without an avatar keeps the app icon", () => {
    expect(
      personaParams({
        name: "Grok",
        handle: "grok",
        avatarUrl: null,
        instructions: "",
      })
    ).toEqual({
      username: "Grok",
    });
  });
});
