import { describe, expect, test } from "bun:test";
import { AGENT_SCOPES } from "@avazal/schema/agents/agent-scopes";
import {
  levelOf,
  SCOPE_AREAS,
  scopeSummary,
  withLevel,
} from "@/settings/api-keys/agent-scope-options";

describe("scopeSummary", () => {
  test("every scope reads as full access", () => {
    expect(scopeSummary(AGENT_SCOPES)).toBe("Full access");
  });

  test("read scopes name the areas they cover", () => {
    expect(scopeSummary(["mail:read", "search:read"])).toBe(
      "Read only: Mail, Search"
    );
  });

  test("mixed scopes name each area's level in words", () => {
    expect(scopeSummary(["chat:read", "chat:write", "search:read"])).toBe(
      "Chat write · Search read"
    );
  });

  test("no scopes reads as no access", () => {
    expect(scopeSummary([])).toBe("No access");
  });
});

describe("scope levels", () => {
  const mail = SCOPE_AREAS[0];

  test("the level is the widest one fully granted", () => {
    expect(mail && levelOf(mail, ["mail:read", "mail:send"]).label).toBe(
      "Read"
    );
    expect(
      mail && levelOf(mail, ["mail:read", "mail:write", "mail:send"]).label
    ).toBe("Send");
  });

  test("setting a level replaces only that area's scopes", () => {
    const send = mail?.levels.at(-1);
    expect(
      mail && send && withLevel(["mail:read", "chat:read"], mail, send)
    ).toEqual(["mail:read", "mail:write", "mail:send", "chat:read"]);
  });
});
