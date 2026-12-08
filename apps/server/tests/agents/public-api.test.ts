import { describe, expect, test } from "bun:test";
import {
  AGENT_SCOPES,
  type AgentScope,
  isTargetScope,
} from "@avazal/schema/agents/agent-scopes";
import {
  operationsAt,
  personTools,
  publicOperations,
  requiredScopes,
  triggerTools,
} from "@avazal/schema/public/catalog";
import { approvalPath, RUN_STATUS_PATH } from "@avazal/schema/public/endpoints";
import { PublicApi } from "@avazal/schema/public/public-api";
import { OpenApi } from "@effect/platform";
import { agentTools } from "../../src/public/mcp/mcp-server";

const TOOL_NAME = /^[a-z]+_[a-z_]+$/;
const RPC_PATH = /^\/workspace\/v1\/[a-z]+\.[a-z_]+$/;
const REMOVED_SCOPE = /^(chat|mail|calendar|contacts|linear):/;
const WRITE_VERBS = ["create", "update", "delete", "send", "reply", "publish"];
const RUN_APPROVAL_PATHS = [
  approvalPath("create"),
  approvalPath("status"),
  approvalPath("withdraw"),
];

const accessOf = (scope: AgentScope | { readonly access: string }) =>
  typeof scope === "string" ? (scope.split(":")[1] ?? "") : scope.access;

describe("public api", () => {
  test("OpenAPI documents rate limiting and Retry-After on public operations", () => {
    const spec = OpenApi.fromApi(PublicApi);
    for (const path of requiredScopes().keys()) {
      const response = Object.values(spec.paths[path] ?? {})[0]?.responses[429];
      expect(response, path).toMatchObject({
        headers: { "Retry-After": { schema: { type: "integer", minimum: 1 } } },
      });
    }
    expect(
      spec.paths["/workspace/v1/me.get"]?.post?.responses[429]?.content?.[
        "application/json"
      ]?.schema
    ).toMatchObject({
      properties: {
        code: { enum: ["RateLimited"] },
        retryAfterSeconds: { type: "number" },
      },
    });
  });

  test("every operation is an rpc path that declares its scope", () => {
    const unscoped = [...requiredScopes()]
      .filter(([, scope]) => scope === null)
      .map(([path]) => path);

    expect(requiredScopes().size).toBe(76);
    expect(requiredScopes().get(RUN_STATUS_PATH)).toBe("automations:write");
    for (const [path, scope] of requiredScopes()) {
      if (!RUN_APPROVAL_PATHS.some((approval) => approval === path)) {
        expect(path).toMatch(RPC_PATH);
      }
      if (scope !== null && !isTargetScope(scope)) {
        expect(AGENT_SCOPES).toContain(scope);
      }
    }
    expect(unscoped.sort()).toEqual(
      [
        "/workspace/v1/accounts.list",
        "/workspace/v1/documents.save",
        "/workspace/v1/me.get",
        "/workspace/v1/runs.answer",
        "/workspace/v1/runs.ask",
        ...RUN_APPROVAL_PATHS,
        "/workspace/v1/runs.update",
      ].sort()
    );
  });

  test("writes need a write or send scope", () => {
    for (const [path, scope] of requiredScopes()) {
      const verb = path.split(".")[1] ?? "";
      if (scope !== null && WRITE_VERBS.includes(verb)) {
        expect(accessOf(scope), path).not.toBe("read");
      }
    }
  });

  test("the scopes are the new concept scopes, with no chat, mail, calendar, contacts or linear scope", () => {
    expect(AGENT_SCOPES).toHaveLength(16);
    for (const scope of AGENT_SCOPES) {
      expect(scope).not.toMatch(REMOVED_SCOPE);
    }
  });

  test("REST status and run-bound approval endpoints stay out of the MCP tool catalog", () => {
    const httpOnly = new Set<string>([RUN_STATUS_PATH, ...RUN_APPROVAL_PATHS]);
    expect(
      publicOperations()
        .map((tool) => tool.path)
        .sort()
    ).toEqual(
      [...requiredScopes().keys()].filter((path) => !httpOnly.has(path)).sort()
    );
    for (const tool of publicOperations()) {
      expect(tool.name).toMatch(TOOL_NAME);
      expect(tool.description.length).toBeGreaterThan(10);
      expect(tool.inputSchema.type).toBe("object");
      if (tool.scope !== null && accessOf(tool.scope) === "read") {
        expect(tool.risk).toBe("read");
      }
    }
  });

  test("person-only operations are never an agent's tool, whatever its scopes", () => {
    const names = (scopes: readonly AgentScope[]) =>
      agentTools(scopes).map(({ name }) => name);
    for (const scopes of [[], AGENT_SCOPES]) {
      expect(names(scopes)).not.toContain("runs_status");
      expect(names(scopes)).not.toContain("runs_answer");
      expect(names(scopes)).toContain("me_get");
    }
    expect(personTools()).not.toContain("runs_answer");
    expect(triggerTools()).not.toContain("runs_answer");
    expect(personTools()).toContain("runs_ask");
  });

  test("a key sees the tools its scopes allow, and shared sub-resources follow their target's scope", () => {
    const names = (scopes: readonly AgentScope[]) =>
      agentTools(scopes).map(({ name }) => name);
    expect(names(["messages:read"])).toEqual(
      expect.arrayContaining([
        "messages_list",
        "links_list",
        "conversations_get",
      ])
    );
    expect(names(["messages:read"])).not.toContain("comments_list");
    expect(names(["tasks:read"])).toContain("comments_list");
    expect(names(["tasks:read"])).not.toContain("tasks_create");
    expect(names(["messages:write"])).toEqual(
      expect.arrayContaining(["reactions_create", "messages_create"])
    );
    expect(names(["messages:write"])).not.toContain("messages_send");
    expect(names(["messages:send"])).toContain("messages_send");
    expect(names(["tasks:write"])).not.toContain("reactions_create");
  });
});

describe("risk", () => {
  test("everything that sends or answers people is outward", () => {
    expect(operationsAt("outward").toSorted()).toEqual([
      "asks_reply",
      "comments_create",
      "conversations_create",
      "conversations_update",
      "documents_create",
      "documents_publish",
      "events_create",
      "events_update",
      "links_create",
      "links_delete",
      "links_update",
      "lists_create",
      "me_update",
      "messages_create",
      "messages_delete",
      "messages_send",
      "messages_update",
      "reactions_create",
      "reactions_delete",
      "shares_update",
      "tasks_create",
      "tasks_delete",
      "tasks_update",
    ]);
  });

  test("report, ask and claim are in-app, and messages_create is outward", () => {
    expect(operationsAt("inApp")).toEqual(
      expect.arrayContaining(["runs_update", "runs_ask", "asks_update"])
    );
    expect(operationsAt("outward")).toContain("messages_create");
  });
});
