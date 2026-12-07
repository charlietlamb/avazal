import { expect } from "bun:test";
import { LEDGER_NAME } from "@avazal/ledger/api/endpoints";
import { Effect } from "effect";
import { json, MCP, RESOURCE_METADATA, type Send } from "./harness";
import { hideMcpEvent, MCP_SUBJECT, seedMcpEvent } from "./mcp-event-fixture";

const PROTOCOL = "2025-11-25";
const MCP_TOOLS = [
  "people_find",
  "timeline_get",
  "work_list",
  "events_search",
  "inbox_list",
  "entities_get",
];
const TEMPLATE = "avazal://organizations/{org}/entities/{kind}/{id}";
const NOT_FOUND = {
  code: -32_002,
  message: "MCP error -32002: Resource not found",
};

const mcpClient =
  (send: Send, token: string) =>
  (method: string, params?: object, notification = false) =>
    send(
      MCP,
      json(
        { jsonrpc: "2.0", ...(notification ? {} : { id: 1 }), method, params },
        {
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${token}`,
          "mcp-protocol-version": PROTOCOL,
        }
      )
    );

export const mcpSmoke = (
  send: Send,
  { cookie, orgId }: { readonly cookie: string; readonly orgId: string },
  access: string
) =>
  Effect.gen(function* () {
    const id = yield* seedMcpEvent(orgId);
    const mcp = mcpClient(send, access);
    const init = yield* mcp("initialize", {
      protocolVersion: PROTOCOL,
      capabilities: {},
      clientInfo: { name: "ledger-smoke", version: "1.0.0" },
    });
    expect(init.status).toBe(200);
    expect(init.body.result).toMatchObject({
      protocolVersion: PROTOCOL,
      serverInfo: { name: LEDGER_NAME, title: "Avazal" },
      capabilities: { resources: { subscribe: false } },
    });
    expect(
      (yield* mcp("notifications/initialized", undefined, true)).status
    ).toBe(202);

    const listed = yield* mcp("tools/list");
    const tools = listed.body.result.tools as {
      name: string;
      description: string;
      inputSchema: object;
      outputSchema?: object;
    }[];
    expect(tools.map(({ name }) => name)).toEqual(MCP_TOOLS);
    for (const tool of tools) {
      expect(tool.outputSchema).toBeUndefined();
      expect(tool.description).not.toContain("scope");
      expect(tool).toMatchObject({ annotations: { readOnlyHint: true } });
    }
    expect(tools.find(({ name }) => name === "entities_get")).toMatchObject({
      inputSchema: { required: ["ref"] },
    });
    expect(tools.find(({ name }) => name === "work_list")).toMatchObject({
      inputSchema: { properties: { board: {}, cursor: {} } },
    });
    const work = yield* mcp("tools/call", {
      name: "work_list",
      arguments: { board: "shipped", limit: 1 },
    });
    expect(work.body.result.isError).toBe(false);
    expect(work.body.result.structuredContent).toBeUndefined();
    expect(JSON.parse(work.body.result.content[0]?.text)).toMatchObject({
      items: [],
      nextCursor: null,
    });
    for (const gone of ["links_decide", "events_get", "inbox_counts"]) {
      expect(
        (yield* mcp("tools/call", { name: gone, arguments: {} })).body.error
          .code
      ).toBe(-32_602);
    }

    expect(
      (yield* mcp("resources/templates/list")).body.result.resourceTemplates
    ).toEqual([
      expect.objectContaining({
        uriTemplate: TEMPLATE,
        mimeType: "application/json",
      }),
    ]);
    expect((yield* mcp("resources/list")).body.result.resources).toEqual([]);

    const base = `avazal://organizations/${orgId}/entities`;
    const uri = `${base}/event/${id}`;
    for (const ref of [
      { kind: "event", id },
      { kind: "subject", id: MCP_SUBJECT },
    ]) {
      const entityUri = `${base}/${ref.kind}/${encodeURIComponent(ref.id)}`;
      const called = yield* mcp("tools/call", {
        name: "entities_get",
        arguments: { ref },
      });
      const result = called.body.result;
      expect(result.isError).toBe(false);
      const view = JSON.parse(result.content[0]?.text);
      expect(view).toMatchObject({
        entity: { ref, uri: entityUri },
        links: expect.any(Array),
        evidence: expect.any(Array),
      });
      const direct = yield* send(
        "/v1/entities.get",
        json({ ref }, { authorization: `Bearer ${access}` })
      );
      expect(direct.status).toBe(200);
      expect(direct.body).toEqual(view);
      const read = yield* mcp("resources/read", { uri: entityUri });
      expect(read.body.result.contents).toEqual([
        {
          uri: entityUri,
          mimeType: "application/json",
          text: result.content[0]?.text,
        },
      ]);
    }

    const unauthenticated = yield* mcpClient(send, "avz_at_workspace")(
      "resources/read",
      { uri }
    );
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.headers.get("www-authenticate")).toBe(
      `Bearer resource_metadata="${RESOURCE_METADATA}"`
    );
    const withoutRead = yield* send(
      "/v1/keys.create",
      json({ name: "MCP smoke", scopes: ["links:decide"] }),
      cookie
    );
    expect(withoutRead.status).toBe(200);
    const scoped = mcpClient(send, withoutRead.body.secret);
    expect(
      (yield* scoped("resources/templates/list")).body.result.resourceTemplates
    ).toEqual([]);
    expect((yield* scoped("resources/read", { uri })).body.error).toEqual(
      NOT_FOUND
    );

    for (const rejected of [
      `${base}/event/evt_${"z".repeat(26)}`,
      uri.replace(orgId, "foreign-org"),
      `${base}/event/%ZZ`,
      `${base}/subject/${MCP_SUBJECT}`,
    ]) {
      const read = yield* mcp("resources/read", { uri: rejected });
      expect(read.status).toBe(200);
      expect(read.body.error).toEqual(NOT_FOUND);
    }
    yield* hideMcpEvent(orgId);
    expect((yield* mcp("resources/read", { uri })).body.error).toEqual(
      NOT_FOUND
    );
    const gone = yield* mcp("tools/call", {
      name: "entities_get",
      arguments: { ref: { kind: "event", id } },
    });
    expect(gone.body.result.isError).toBe(true);
    expect(JSON.parse(gone.body.result.content[0]?.text)._tag).toBe(
      "EntityNotFound"
    );
  });
