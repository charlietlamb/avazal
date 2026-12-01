import { describe, expect, test } from "bun:test";
import { AGENT_SCOPES } from "./agent-scopes";
import { levelOf, SCOPE_AREAS, scopeSummary, withLevel } from "./scope-levels";

describe("scopeSummary", () => {
  test("every scope reads as full access", () => {
    expect(scopeSummary(AGENT_SCOPES)).toBe("Full access");
  });

  test("read scopes name the areas they cover", () => {
    expect(scopeSummary(["messages:read", "search:read"])).toBe(
      "Read only: Messages, Search"
    );
  });

  test("mixed scopes name each area's level in words", () => {
    expect(scopeSummary(["tasks:read", "tasks:write", "search:read"])).toBe(
      "Tasks write · Search read"
    );
  });

  test("no scopes reads as no access", () => {
    expect(scopeSummary([])).toBe("No access");
  });
});

describe("scope levels", () => {
  const messages = SCOPE_AREAS[0];

  test("the level is the widest one fully granted", () => {
    expect(
      messages && levelOf(messages, ["messages:read", "messages:send"]).label
    ).toBe("Read");
    expect(
      messages &&
        levelOf(messages, ["messages:read", "messages:write", "messages:send"])
          .label
    ).toBe("Send");
  });

  test("setting a level replaces only that area's scopes", () => {
    const send = messages?.levels.at(-1);
    expect(
      messages &&
        send &&
        withLevel(["messages:read", "tasks:read"], messages, send)
    ).toEqual([
      "messages:read",
      "messages:write",
      "messages:send",
      "tasks:read",
    ]);
  });
});
