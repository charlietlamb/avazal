import { describe, expect, test } from "bun:test";
import { Option } from "effect";
import { AGENT_SCOPES, type AgentScope, narrowScopes } from "./agent-scopes";

describe("narrowScopes", () => {
  test("keeps only scopes both the key and the identity allow", () => {
    expect(
      narrowScopes(
        ["tasks:read", "tasks:write", "messages:read"],
        ["tasks:read", "tasks:write", "search:read"]
      )
    ).toEqual(Option.some(["tasks:read", "tasks:write"]));
  });

  test("an empty intersection signs nobody in", () => {
    expect(narrowScopes(["messages:read"], ["tasks:read"])).toEqual(
      Option.none()
    );
  });

  test("never widens a key", () => {
    for (const scope of AGENT_SCOPES) {
      const key: readonly AgentScope[] = [scope];
      const narrowed = Option.getOrElse(
        narrowScopes(key, AGENT_SCOPES),
        () => []
      );
      expect(narrowed.every((kept) => key.includes(kept))).toBe(true);
    }
  });
});
