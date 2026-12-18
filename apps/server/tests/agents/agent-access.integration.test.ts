import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { apikey, member } from "@avazal/db/schema";
import { MCP_PATH } from "@avazal/schema/public/endpoints";
import { signUp } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { makeFetch } from "../../src/app";
import { withRetryAfter } from "../../src/http/retry-after";
import { ApiHarness, apiClient } from "../api-client";
import { withhold, withholdWorkspaceFeatures } from "../test-billing";
import {
  API_ORIGIN,
  authSession,
  signUpAsOwner,
} from "../worker/worker-harness";

const READ = ["messages:read", "search:read", "documents:read"];

const machine = Effect.map(
  Effect.map(makeFetch, withRetryAfter),
  (fetch) => (path: string, headers: Record<string, string>, body?: unknown) =>
    Effect.promise(async () => {
      const response = await fetch(
        new Request(`${API_ORIGIN}${path}`, {
          method: "POST",
          headers: {
            accept: "application/json, text/event-stream",
            "content-type": "application/json",
            ...headers,
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        })
      );
      const text = await response.text();
      return {
        status: response.status,
        headers: response.headers,
        body: text === "" ? undefined : JSON.parse(text),
      };
    })
);

const owner = (email: string) =>
  Effect.gen(function* () {
    const session = yield* authSession;
    yield* signUp(session, email);
    const call = yield* apiClient(session);
    expect((yield* call("/v1/org/settings")).status).toBe(200);
    return call;
  });

const createKey = (
  call: Effect.Effect.Success<ReturnType<typeof apiClient>>,
  scopes: readonly string[] = READ
) =>
  Effect.map(
    call("/v1/agents/keys", {
      method: "POST",
      body: JSON.stringify({ name: "Test agent", scopes }),
    }),
    (created) => {
      expect(created.status).toBe(201);
      const body = created.body as { key: { id: string }; secret: string };
      return { id: body.key.id, secret: body.secret };
    }
  );

const decodeListedTools = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      name: Schema.String,
      annotations: Schema.Struct({ destructiveHint: Schema.Boolean }),
    })
  )
);

const withDb = <A>(run: (db: Database["Type"]) => Promise<A>) =>
  Effect.flatMap(Database, (db) => Effect.promise(() => run(db)));

it.live(ApiHarness, 90_000)("agent access", (it) => {
  it.effect("an API key authenticates with its scopes without a plan", () =>
    Effect.gen(function* () {
      const {
        session,
        owner: { organizationId },
      } = yield* signUpAsOwner("agent-me");
      yield* withholdWorkspaceFeatures(organizationId);
      const call = yield* apiClient(session);
      const key = yield* createKey(call);
      const rpc = yield* machine;

      const header = yield* rpc("/workspace/v1/me.get", {
        "x-api-key": key.secret,
      });
      const bearer = yield* rpc("/workspace/v1/me.get", {
        authorization: `Bearer ${key.secret}`,
      });

      expect(key.secret.startsWith("avz_")).toBe(true);
      expect(header.status).toBe(200);
      expect(header.body.key.scopes).toEqual(READ);
      expect(bearer.status).toBe(200);
    }).pipe(Effect.scoped)
  );

  it.effect("missing, wrong and cookie-only credentials are rejected", () =>
    Effect.gen(function* () {
      const call = yield* owner("agent-anon@agents.test");
      const rpc = yield* machine;

      const missing = yield* rpc("/workspace/v1/me.get", {});
      expect(missing.status).toBe(401);
      expect(missing.body._tag).toBe("KeyRequired");
      expect(missing.body.message).toContain("Settings → API keys");
      expect(
        (yield* rpc("/workspace/v1/me.get", {
          "x-api-key": "avz_not-a-real-key",
        })).status
      ).toBe(401);
      expect(
        (yield* call("/workspace/v1/me.get", { method: "POST" })).status
      ).toBe(401);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "a throttled key gets a retry hint instead of an auth challenge",
    () =>
      Effect.gen(function* () {
        const call = yield* owner("agent-throttle@agents.test");
        const key = yield* createKey(call);
        const rpc = yield* machine;
        const auth = { "x-api-key": key.secret };
        const listTools = { jsonrpc: "2.0", id: 1, method: "tools/list" };
        yield* withDb((db) =>
          db
            .update(apikey)
            .set({ rateLimitMax: 1 })
            .where(eq(apikey.id, key.id))
        );

        expect((yield* rpc("/workspace/v1/me.get", auth)).status).toBe(200);

        const rest = yield* rpc("/workspace/v1/me.get", auth);
        expect(rest.status).toBe(429);
        expect(rest.body).toMatchObject({
          _tag: "RateLimited",
          code: "RateLimited",
        });
        expect(rest.body.retryAfterSeconds).toBeGreaterThan(0);
        expect(rest.body.retryAfterSeconds).toBeLessThanOrEqual(60);
        expect(rest.headers.get("retry-after")).toBe(
          String(rest.body.retryAfterSeconds)
        );

        const mcp = yield* rpc(MCP_PATH, auth, listTools);
        expect(mcp.status).toBe(429);
        expect(mcp.headers.get("www-authenticate")).toBeNull();
        expect(mcp.headers.get("retry-after")).toBe(
          String(mcp.body.retryAfterSeconds)
        );

        const invalid = yield* rpc(
          MCP_PATH,
          { "x-api-key": "avz_invalid" },
          listTools
        );
        expect(invalid.status).toBe(401);
        expect(invalid.headers.get("www-authenticate")).toContain("Bearer");

        yield* withDb((db) =>
          db
            .update(apikey)
            .set({ lastRequest: new Date(0) })
            .where(eq(apikey.id, key.id))
        );
        expect((yield* rpc("/workspace/v1/me.get", auth)).status).toBe(200);
      }).pipe(Effect.scoped)
  );

  it.effect("an operation outside the key's scopes is forbidden", () =>
    Effect.gen(function* () {
      const call = yield* owner("agent-scope@agents.test");
      const key = yield* createKey(call);
      const rpc = yield* machine;

      const denied = yield* rpc(
        "/workspace/v1/messages.create",
        { "x-api-key": key.secret },
        { to: ["a@b.test"], subject: "Hi", draft: true }
      );
      const allowed = yield* rpc(
        "/workspace/v1/search.query",
        { "x-api-key": key.secret },
        { q: "hello" }
      );

      const triggers = yield* Effect.forEach(
        ["create", "update", "delete", "run"],
        (op) =>
          rpc(
            `/workspace/v1/triggers.${op}`,
            { "x-api-key": key.secret },
            { id: "trg_forged" }
          )
      );

      expect(denied.status).toBe(403);
      expect(denied.body).toMatchObject({
        _tag: "ScopeRequired",
        scope: "messages:write",
      });
      for (const refused of triggers) {
        expect(refused.status).toBe(403);
        expect(refused.body).toMatchObject({
          _tag: "ScopeRequired",
          scope: "automations:write",
        });
      }
      expect(allowed.status).toBe(200);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "AK-02 a key outside a run can't call an ask-first operation, but still reads",
    () =>
      Effect.gen(function* () {
        const call = yield* owner("agent-askfirst@agents.test");
        const key = yield* createKey(call, [
          ...READ,
          "automations:write",
          "settings:write",
        ]);
        const rpc = yield* machine;

        const refused = yield* rpc(
          "/workspace/v1/triggers.delete",
          { "x-api-key": key.secret },
          { id: "trg_forged" }
        );
        const read = yield* rpc("/workspace/v1/me.get", {
          "x-api-key": key.secret,
        });
        const assistant = yield* rpc(
          "/workspace/v1/settings.update",
          { "x-api-key": key.secret },
          { assistant: {} }
        );
        const drafting = yield* rpc(
          "/workspace/v1/settings.update",
          { "x-api-key": key.secret },
          { drafting: {} }
        );

        expect(refused.status).toBe(403);
        expect(refused.body).toMatchObject({
          _tag: "ToolNotGranted",
          tool: "triggers_delete",
        });
        expect(assistant.body).toMatchObject({ _tag: "ToolNotGranted" });
        expect(drafting.body?._tag).not.toBe("ToolNotGranted");
        expect(read.status).toBe(200);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "assistant tools pass the gate while assistant is on and refuse with FeatureOff while it is off",
    () =>
      Effect.gen(function* () {
        const call = yield* owner("agent-assistant-off@agents.test");
        const key = yield* createKey(call, [
          ...READ,
          "automations:read",
          "automations:write",
        ]);
        const rpc = yield* machine;
        const me = yield* rpc("/workspace/v1/me.get", {
          "x-api-key": key.secret,
        });
        const ask = "chcv_missing@1.000100";

        const tools = Effect.forEach(
          [
            ["/workspace/v1/runs.create", { ask, agent: "avazal" }],
            ["/workspace/v1/asks.update", { id: ask, claimed: true }],
            [
              "/workspace/v1/asks.update",
              {
                id: ask,
                link: {
                  _tag: "PullRequest",
                  url: "https://github.com/a/b/pull/1",
                },
              },
            ],
            ["/workspace/v1/asks.list", {}],
          ] as const,
          ([path, body]) => rpc(path, { "x-api-key": key.secret }, body)
        );
        const outcomes = Effect.map(tools, (responses) =>
          responses.map(({ status, body }) => [status, body._tag])
        );

        expect(yield* outcomes).not.toContainEqual([403, "FeatureOff"]);

        yield* withhold(me.body.organizationId, "assistant");
        expect(yield* outcomes).toEqual(
          Array.from({ length: 4 }, () => [403, "FeatureOff"])
        );
      }).pipe(Effect.scoped)
  );

  it.effect("the key list never returns secrets", () =>
    Effect.gen(function* () {
      const call = yield* owner("agent-list@agents.test");
      const key = yield* createKey(call);
      const list = yield* call("/v1/agents/keys");

      expect(list.status).toBe(200);
      expect(list.body).toHaveLength(1);
      expect(JSON.stringify(list.body)).not.toContain(key.secret);
    }).pipe(Effect.scoped)
  );

  it.effect("a key created without an expiry expires in 90 days", () =>
    Effect.gen(function* () {
      const call = yield* owner("agent-default-expiry@agents.test");
      const before = Date.now();
      const key = yield* createKey(call);
      const [row] = yield* withDb((db) =>
        db
          .select({ expiresAt: apikey.expiresAt })
          .from(apikey)
          .where(eq(apikey.id, key.id))
      );

      const days = ((row?.expiresAt?.getTime() ?? 0) - before) / 86_400_000;
      expect(Math.round(days)).toBe(90);
    }).pipe(Effect.scoped)
  );

  it.effect("revoked and expired keys stop working", () =>
    Effect.gen(function* () {
      const call = yield* owner("agent-revoke@agents.test");
      const revoked = yield* createKey(call);
      const expired = yield* createKey(call);
      const rpc = yield* machine;

      const removal = yield* call(`/v1/agents/keys/${revoked.id}`, {
        method: "DELETE",
      });
      yield* withDb((db) =>
        db
          .update(apikey)
          .set({ expiresAt: new Date(Date.UTC(2020, 0, 1)) })
          .where(eq(apikey.id, expired.id))
      );

      expect(removal.status).toBe(204);
      expect(
        (yield* rpc("/workspace/v1/me.get", { "x-api-key": revoked.secret }))
          .status
      ).toBe(401);
      expect(
        (yield* rpc("/workspace/v1/me.get", { "x-api-key": expired.secret }))
          .status
      ).toBe(401);
    }).pipe(Effect.scoped)
  );

  it.effect("a session-bound key is revoked when that session signs out", () =>
    Effect.gen(function* () {
      const session = yield* authSession;
      yield* signUp(session, "agent-session@agents.test");
      const call = yield* apiClient(session);
      const rpc = yield* machine;
      const mint = (endsWithSession: boolean) =>
        Effect.map(
          call("/v1/agents/keys", {
            method: "POST",
            body: JSON.stringify({
              name: "Desktop",
              scopes: READ,
              endsWithSession,
            }),
          }),
          (created) => (created.body as { secret: string }).secret
        );
      const bound = yield* mint(true);
      const kept = yield* mint(false);

      yield* Effect.promise(() => session.post("/api/auth/sign-out", {}));

      expect(
        (yield* rpc("/workspace/v1/me.get", { "x-api-key": bound })).status
      ).toBe(401);
      expect(
        (yield* rpc("/workspace/v1/me.get", { "x-api-key": kept })).status
      ).toBe(200);
    }).pipe(Effect.scoped)
  );

  it.effect("a key stops working when its member leaves the workspace", () =>
    Effect.gen(function* () {
      const call = yield* owner("agent-leave@agents.test");
      const key = yield* createKey(call);
      const rpc = yield* machine;
      const me = yield* rpc("/workspace/v1/me.get", {
        "x-api-key": key.secret,
      });

      yield* withDb((db) =>
        db.delete(member).where(eq(member.userId, me.body.userId))
      );

      expect(
        (yield* rpc("/workspace/v1/me.get", { "x-api-key": key.secret })).status
      ).toBe(401);
    }).pipe(Effect.scoped)
  );

  it.effect("mcp lists only the tools the key's scopes allow", () =>
    Effect.gen(function* () {
      const call = yield* owner("agent-mcp@agents.test");
      const key = yield* createKey(call);
      const rpc = yield* machine;
      const auth = { authorization: `Bearer ${key.secret}` };

      const unauthenticated = yield* rpc(
        MCP_PATH,
        {},
        { jsonrpc: "2.0", id: 1, method: "tools/list" }
      );
      const tools = yield* rpc(MCP_PATH, auth, {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/list",
      });
      const names = (tools.body.result.tools as { name: string }[]).map(
        (tool) => tool.name
      );
      const search = yield* rpc(MCP_PATH, auth, {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "search", arguments: { query: "hello" } },
      });
      const operations = yield* rpc(`${MCP_PATH}?tools=operations`, auth, {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/list",
      });
      const operationNames = (
        operations.body.result.tools as { name: string }[]
      ).map((tool) => tool.name);

      expect(unauthenticated.status).toBe(401);
      expect(unauthenticated.headers.get("www-authenticate")).toContain(
        "Bearer"
      );
      expect(names).toEqual(
        expect.arrayContaining(["search", "read", "whoami"])
      );
      expect(names).not.toContain("send");
      expect(names.length).toBeLessThan(operationNames.length);
      expect(operationNames).toContain("search_query");
      expect(operationNames).not.toContain("messages_create");
      expect(search.body.result.isError).toBeFalsy();
    }).pipe(Effect.scoped)
  );

  it.effect(
    "mcp lists the assistant and trigger tools, askFirst ones destructive",
    () =>
      Effect.gen(function* () {
        const call = yield* owner("agent-mcp-assistant@agents.test");
        const key = yield* createKey(call, [
          "automations:read",
          "automations:write",
          "settings:write",
        ]);
        const rpc = yield* machine;
        const listed = yield* rpc(
          MCP_PATH,
          { authorization: `Bearer ${key.secret}` },
          { jsonrpc: "2.0", id: 1, method: "tools/list" }
        );
        const hints = new Map(
          decodeListedTools(listed.body.result.tools).map((tool) => [
            tool.name,
            tool.annotations.destructiveHint,
          ])
        );

        expect(hints.get("inbox")).toBe(false);
        expect(hints.get("follow_up")).toBe(true);
        expect(hints.get("settings")).toBe(false);
        expect(hints.get("search")).toBe(false);
        expect(hints.get("automation")).toBe(true);
      }).pipe(Effect.scoped)
  );

  it.effect("mcp speaks the protocol: initialize, resources, prompts", () =>
    Effect.gen(function* () {
      const call = yield* owner("agent-mcp-protocol@agents.test");
      const key = yield* createKey(call);
      const rpc = yield* machine;
      const auth = { "x-api-key": key.secret };
      const mcp = (method: string, params?: unknown) =>
        rpc(MCP_PATH, auth, { jsonrpc: "2.0", id: 1, method, params });

      const initialized = yield* mcp("initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "test", version: "1.0.0" },
      });
      const templates = yield* mcp("resources/templates/list");
      const prompts = yield* mcp("prompts/list");
      const prompt = yield* mcp("prompts/get", {
        name: "triage_inbox",
        arguments: {},
      });
      const ping = yield* mcp("ping");
      const unknownTool = yield* mcp("tools/call", {
        name: "drafts_send",
        arguments: {},
      });
      const foreign = yield* rpc(
        MCP_PATH,
        { ...auth, origin: "https://evil.example" },
        { jsonrpc: "2.0", id: 1, method: "ping" }
      );

      expect(initialized.body.result.protocolVersion).toBe("2025-06-18");
      expect(Object.keys(initialized.body.result.capabilities)).toEqual(
        expect.arrayContaining(["tools", "resources", "prompts"])
      );
      expect(
        (
          templates.body.result.resourceTemplates as { uriTemplate: string }[]
        ).map((template) => template.uriTemplate)
      ).toEqual([
        "avazal://conversations/{id}",
        "avazal://messages/{id}",
        "avazal://files/{id}",
        "avazal://documents/{id}",
      ]);
      expect(
        (prompts.body.result.prompts as { name: string }[]).map(
          (entry) => entry.name
        )
      ).toEqual(["triage_inbox", "catch_up_chat", "read_link"]);
      expect(prompt.body.result.messages[0].content.text).toContain(
        "nextCursor"
      );
      expect(ping.body.result).toEqual({});
      expect(unknownTool.body.error.code).toBe(-32_602);
      expect(foreign.status).toBe(403);
    }).pipe(Effect.scoped)
  );

  it.effect("lists page with cursors over rpc, mcp tools and resources", () =>
    Effect.gen(function* () {
      const call = yield* owner("agent-pages@agents.test");
      const key = yield* createKey(call, ["documents:read", "documents:write"]);
      const rpc = yield* machine;
      const auth = { "x-api-key": key.secret };
      for (const name of ["One", "Two", "Three"]) {
        const created = yield* rpc("/workspace/v1/documents.create", auth, {
          parentId: null,
          name,
          kind: "file",
          markdown: `# ${name}`,
        });
        expect(created.status).toBeLessThan(300);
      }

      const first = yield* rpc("/workspace/v1/documents.list", auth, {
        limit: 2,
      });
      const second = yield* rpc("/workspace/v1/documents.list", auth, {
        limit: 2,
        cursor: first.body.nextCursor,
      });
      const invalid = yield* rpc("/workspace/v1/documents.list", auth, {
        cursor: "nope",
      });
      const tool = yield* rpc(MCP_PATH, auth, {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "search",
          arguments: { type: "document", limit: 2 },
        },
      });
      const resources = yield* rpc(MCP_PATH, auth, {
        jsonrpc: "2.0",
        id: 2,
        method: "resources/list",
      });
      const resource = yield* rpc(MCP_PATH, auth, {
        jsonrpc: "2.0",
        id: 3,
        method: "resources/read",
        params: { uri: resources.body.result.resources[0].uri },
      });

      const ids = [...first.body.items, ...second.body.items].map(
        (item: { id: string }) => item.id
      );
      expect(first.body.items).toHaveLength(2);
      expect(typeof first.body.nextCursor).toBe("string");
      expect(second.body.items).toHaveLength(1);
      expect(second.body.nextCursor).toBeNull();
      expect(new Set(ids).size).toBe(3);
      expect(invalid.status).toBe(400);
      expect(invalid.body._tag).toBe("InvalidCursor");
      const page = JSON.parse(tool.body.result.content[0].text);
      expect(page.items).toHaveLength(2);
      expect(page.nextCursor).toBe(first.body.nextCursor);
      expect(resources.body.result.resources).toHaveLength(3);
      expect(resource.body.result.contents[0].mimeType).toBe(
        "application/json"
      );
    }).pipe(Effect.scoped)
  );
});
