import { jsonRpcError } from "@avazal/agent-api/json-rpc-error";
import { makeAgentMcpHandler } from "@avazal/agent-api/make-agent-mcp-handler";
import type { WebHandler } from "@avazal/agent-api/web-handler";
import type { AuthConfigShape } from "@avazal/auth/config";
import { mcpResourceFor } from "@avazal/auth/oauth/mcp-audiences";
import {
  API_KEY_HEADER,
  CLIENT_HEADER,
  RUN_HEADER,
} from "@avazal/schema/public/agent-authentication";
import { operationPath } from "@avazal/schema/public/endpoints";
import { Me } from "@avazal/schema/public/me";
import { resourceMetadataUrl } from "@avazal/schema/public/oauth";
import { Either, Schema } from "effect";
import { publicOrigin } from "../../http/public-origin";
import { makeMcpServer } from "./mcp-server";
import { withRecordLinks } from "./record-links";
import { toolsetOf } from "./toolset-name";

const decodeMe = Schema.decodeUnknownPromise(Me);

const signInRequired = (resource: string) =>
  jsonRpcError(401, -32_001, "Sign in to Avazal, or send an Avazal API key", {
    "WWW-Authenticate": `Bearer realm="avazal", resource_metadata="${resourceMetadataUrl(resource)}"`,
  });

export const makeMcpHandler = (
  publicApi: WebHandler,
  config: AuthConfigShape
) =>
  makeAgentMcpHandler({
    api: publicApi,
    credentials: {
      added: { [CLIENT_HEADER]: "mcp" },
      forwarded: ["authorization", API_KEY_HEADER, RUN_HEADER],
    },
    authenticate: async (rpc, request) => {
      const me = await rpc(operationPath("me.get"), {});
      if (!me.ok) {
        return Either.left(
          me.status === 401
            ? signInRequired(mcpResourceFor(config, publicOrigin(request)))
            : me
        );
      }
      const body = await decodeMe(await me.json());
      return Either.right({ scopes: body.key.scopes, identity: body.identity });
    },
    makeServer: (rpc, { scopes, identity }, url) =>
      makeMcpServer(
        withRecordLinks(rpc, config.origins.site),
        scopes,
        identity,
        toolsetOf(url)
      ),
  });
