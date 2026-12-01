import { describe, expect, test } from "bun:test";
import {
  AGENT_SCOPES,
  type AgentScope,
} from "@avazal/schema/agents/agent-scopes";
import {
  operationsAt,
  personTools,
  publicOperations,
  requiredScopes,
  triggerTools,
} from "@avazal/schema/public/catalog";
import { agentTools } from "../../src/public/mcp/mcp-server";

const TOOL_NAME = /^[a-z]+_[a-z_]+$/;
const RPC_PATH = /^\/v1\/[a-z]+\.[a-z_]+$/;

describe("public api", () => {
  test("every operation is an rpc path that declares its scope", () => {
    const unscoped = [...requiredScopes()]
      .filter(([, scope]) => scope === null)
      .map(([path]) => path);

    expect(requiredScopes().size).toBeGreaterThan(30);
    for (const [path, scope] of requiredScopes()) {
      expect(path).toMatch(RPC_PATH);
      if (scope !== null) {
        expect(AGENT_SCOPES).toContain(scope);
      }
    }
    expect(unscoped.sort()).toEqual([
      "/v1/asks.decide",
      "/v1/me.get",
      "/v1/runs.artifact",
      "/v1/runs.ask",
      "/v1/runs.report",
    ]);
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
    for (const [path, scope] of requiredScopes()) {
      const action = path.split(".")[1] ?? "";
      if (writes.includes(action)) {
        expect(scope?.endsWith(":read")).toBe(false);
      }
    }
  });

  test("mcp exposes one tool per operation with an object input schema", () => {
    expect(
      publicOperations()
        .map((tool) => tool.path)
        .sort()
    ).toEqual([...requiredScopes().keys()].sort());
    for (const tool of publicOperations()) {
      expect(tool.name).toMatch(TOOL_NAME);
      expect(tool.description.length).toBeGreaterThan(10);
      expect(tool.inputSchema.type).toBe("object");
      if (tool.scope?.endsWith(":read")) {
        expect(tool.risk).toBe("read");
      }
    }
  });

  test("person-only operations are never an agent's tool, whatever its scopes", () => {
    const names = (scopes: readonly AgentScope[]) =>
      agentTools(scopes).map(({ name }) => name);
    for (const scopes of [[], AGENT_SCOPES]) {
      expect(names(scopes)).not.toContain("asks_decide");
      expect(names(scopes)).toContain("me_get");
    }
    expect(personTools()).not.toContain("asks_decide");
    expect(triggerTools()).not.toContain("asks_decide");
    expect(personTools()).toContain("runs_ask");
  });
});

describe("risk", () => {
  test("everything that sends or answers people is outward", () => {
    expect(operationsAt("outward").toSorted()).toEqual([
      "documents_publish",
      "drafts_send",
      "events_respond",
      "linear_comment",
      "linear_create",
      "linear_update",
      "meetings_book",
      "messages_edit",
      "messages_react",
      "messages_send",
      "outbox_reschedule",
      "outbox_send_now",
      "shares_disable",
      "shares_enable",
      "threads_reply",
      "tracking_send",
      "work_complete",
    ]);
  });

  test("report and ask are in-app", () => {
    expect(operationsAt("inApp")).toEqual(
      expect.arrayContaining(["runs_report", "runs_ask", "threads_draft_reply"])
    );
  });
});
