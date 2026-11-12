import { describe, expect, test } from "bun:test";
import { AGENT_SCOPES } from "@avazal/schema/agents/agent-scopes";
import {
  PUBLIC_OPERATIONS,
  REQUIRED_SCOPES,
} from "@avazal/schema/public/catalog";

const TOOL_NAME = /^[a-z]+_[a-z_]+$/;
const RPC_PATH = /^\/v1\/[a-z]+\.[a-z_]+$/;

describe("public api", () => {
  test("every operation is an rpc path that declares its scope", () => {
    const unscoped = [...REQUIRED_SCOPES]
      .filter(([, scope]) => scope === null)
      .map(([path]) => path);

    expect(REQUIRED_SCOPES.size).toBeGreaterThan(30);
    for (const [path, scope] of REQUIRED_SCOPES) {
      expect(path).toMatch(RPC_PATH);
      if (scope !== null) {
        expect(AGENT_SCOPES).toContain(scope);
      }
    }
    expect(unscoped).toEqual(["/v1/me.get"]);
  });

  test("writes need a write or send scope", () => {
    const writes = [
      "create",
      "update",
      "send",
      "reply",
      "react",
      "respond",
      "edit",
    ];
    for (const [path, scope] of REQUIRED_SCOPES) {
      const action = path.split(".")[1] ?? "";
      if (writes.includes(action)) {
        expect(scope?.endsWith(":read")).toBe(false);
      }
    }
  });

  test("mcp exposes one tool per operation with an object input schema", () => {
    expect(PUBLIC_OPERATIONS.map((tool) => tool.path).sort()).toEqual(
      [...REQUIRED_SCOPES.keys()].sort()
    );
    for (const tool of PUBLIC_OPERATIONS) {
      expect(tool.name).toMatch(TOOL_NAME);
      expect(tool.description.length).toBeGreaterThan(10);
      expect(tool.inputSchema.type).toBe("object");
      expect(tool.readOnly).toBe(
        tool.scope === null || tool.scope.endsWith(":read")
      );
    }
  });
});
