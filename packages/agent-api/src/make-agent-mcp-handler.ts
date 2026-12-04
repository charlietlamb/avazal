import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Either } from "effect";
import { type CredentialPolicy, credentialHeaders } from "./credential-headers";
import { jsonRpcError } from "./json-rpc-error";
import { makeRpc } from "./make-rpc";
import type { Rpc } from "./rpc";
import type { WebHandler } from "./web-handler";

export interface AgentMcpHandlerOptions<Session> {
  readonly api: WebHandler;
  readonly authenticate: (
    rpc: Rpc,
    request: Request
  ) => Promise<Either.Either<Session, Response>>;
  readonly credentials: CredentialPolicy;
  readonly makeServer: (rpc: Rpc, session: Session, url: URL) => Server;
}

const isForeignOrigin = (request: Request) => {
  const origin = request.headers.get("origin");
  return origin !== null && origin !== new URL(request.url).origin;
};

export const makeAgentMcpHandler =
  <Session>({
    api,
    authenticate,
    credentials,
    makeServer,
  }: AgentMcpHandlerOptions<Session>): WebHandler =>
  async (request) => {
    if (request.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: "POST" } });
    }
    if (isForeignOrigin(request)) {
      return jsonRpcError(403, -32_000, "Origin not allowed");
    }
    const url = new URL(request.url);
    const rpc = makeRpc(
      api,
      url.origin,
      credentialHeaders(request, credentials)
    );
    const session = await authenticate(rpc, request);
    if (Either.isLeft(session)) {
      return session.left;
    }
    const transport = new WebStandardStreamableHTTPServerTransport({
      enableJsonResponse: true,
    });
    const server = makeServer(rpc, session.right, url);
    await server.connect(transport);
    try {
      return await transport.handleRequest(request);
    } finally {
      await server.close();
    }
  };
