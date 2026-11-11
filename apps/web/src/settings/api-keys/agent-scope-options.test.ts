import { describe, expect, test } from "bun:test";
import { AGENT_SCOPES } from "@avazal/schema/agents/agent-scopes";
import { scopeSummary } from "@/settings/api-keys/agent-scope-options";

describe("scopeSummary", () => {
  test("every scope reads as full access", () => {
    expect(scopeSummary(AGENT_SCOPES)).toBe("Full access");
  });

  test("read scopes name the areas they cover", () => {
    expect(scopeSummary(["mail:read", "search:read"])).toBe(
      "Read only: mail, search"
    );
  });

  test("mixed scopes group levels by area", () => {
    expect(scopeSummary(["mail:read", "mail:send", "chat:read"])).toBe(
      "mail read/send, chat read"
    );
  });
});
