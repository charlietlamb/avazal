import {
  API_KEY_HEADER,
  CLIENT_HEADER,
  RUN_HEADER,
} from "@avazal/schema/public/agent-authentication";
import { Me } from "@avazal/schema/public/me";
import { resourceMetadataUrl } from "@avazal/schema/public/oauth";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Schema } from "effect";
import { publicOrigin } from "../../http/public-origin";
import { makeMcpServer, TOOLSETS, type ToolsetName } from "./mcp-server";

type WebHandler = (request: Request) => Promise<Response>;

const FORWARDED_HEADERS = ["authorization", API_KEY_HEADER, RUN_HEADER];

const jsonRpcError = (
  status: number,
  code: number,
  message: string,
  headers: HeadersInit = {}
) =>
  Response.json(
    { jsonrpc: "2.0", error: { code, message }, id: null },
    { status, headers }
  );

const signInRequired = (request: Request) =>
  jsonRpcError(401, -32_001, "Sign in to Avazal, or send an Avazal API key", {
    "WWW-Authenticate": `Bearer realm="avazal", resource_metadata="${resourceMetadataUrl(publicOrigin(request))}"`,
  });

const credentialHeaders = (request: Request) => {
  const headers = new Headers({
    "content-type": "application/json",
    [CLIENT_HEADER]: "mcp",
  });
  for (const name of FORWARDED_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) {
      headers.set(name, value);
    }
  }
  return headers;
};

/* Browsers always send Origin; a foreign one means a page is trying to reach the server through the user's network, so it is refused. */
const isForeignOrigin = (request: Request) => {
  const origin = request.headers.get("origin");
  return origin !== null && origin !== new URL(request.url).origin;
};

const decodeMe = Schema.decodeUnknownPromise(Me);

/* ?tools=operations serves one tool per API operation, for comparing against the workflow tools. */
const toolsetOf = (url: URL): ToolsetName =>
  TOOLSETS.find((name) => name === url.searchParams.get("tools")) ?? "workflow";

const agentOf = async (me: Response) => {
  const body = await decodeMe(await me.json());
  return { scopes: body.key.scopes, identity: body.identity };
};

/* Stateless streamable HTTP: every POST carries the key, so there is no session to resume and no server-initiated stream to open with GET. */
export const makeMcpHandler =
  (publicApi: WebHandler): WebHandler =>
  async (request) => {
    if (request.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: "POST" } });
    }
    if (isForeignOrigin(request)) {
      return jsonRpcError(403, -32_000, "Origin not allowed");
    }
    const origin = new URL(request.url).origin;
    const headers = credentialHeaders(request);
    const rpc = (path: string, body: unknown) =>
      publicApi(
        new Request(`${origin}${path}`, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
        })
      );
    const me = await rpc("/v1/me.get", {});
    if (!me.ok) {
      return me.status === 401 ? signInRequired(request) : me;
    }
    const transport = new WebStandardStreamableHTTPServerTransport({
      enableJsonResponse: true,
    });
    const { identity, scopes } = await agentOf(me);
    const server = makeMcpServer(
      rpc,
      scopes,
      identity,
      toolsetOf(new URL(request.url))
    );
    await server.connect(transport);
    try {
      return await transport.handleRequest(request);
    } finally {
      await server.close();
    }
  };
