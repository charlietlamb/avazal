import {
  HttpApiMiddleware,
  HttpApiSchema,
  type OpenApi,
} from "@effect/platform";
import { Schema } from "effect";
import { AgentScope } from "../agents/agent-scopes";
import { AskAction } from "../agents/runs/events";
import { AccessPending, RateLimited } from "../errors";
import { CurrentMember } from "../principal";
import { API_KEY_EXAMPLE } from "./endpoints";

export const API_KEY_HEADER = "x-api-key";
export const RUN_HEADER = "x-avazal-run";
export const CLIENT_HEADER = "x-avazal-client";

export class KeyRequired extends Schema.TaggedError<KeyRequired>()(
  "KeyRequired",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 401 })
) {}

export class ScopeRequired extends Schema.TaggedError<ScopeRequired>()(
  "ScopeRequired",
  { scope: AgentScope, message: Schema.String },
  HttpApiSchema.annotations({ status: 403 })
) {}

export class OutsideRun extends Schema.TaggedError<OutsideRun>()(
  "OutsideRun",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 403 })
) {}

export class ToolNotGranted extends Schema.TaggedError<ToolNotGranted>()(
  "ToolNotGranted",
  { tool: Schema.String, message: Schema.String },
  HttpApiSchema.annotations({ status: 403 })
) {}

export class AskFirst extends Schema.TaggedError<AskFirst>()(
  "AskFirst",
  { action: AskAction, message: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

/* No `security` here: Effect retries every scheme on failure, which would turn a 403 into a 401. The schemes are added to the spec by `withAgentSecurity`. */
export class AgentAuthentication extends HttpApiMiddleware.Tag<AgentAuthentication>()(
  "AgentAuthentication",
  {
    failure: Schema.Union(
      KeyRequired,
      RateLimited,
      AccessPending,
      ScopeRequired,
      OutsideRun,
      ToolNotGranted,
      AskFirst
    ),
    provides: CurrentMember,
  }
) {}

const AGENT_SECURITY = [{ apiKey: [] }, { bearer: [] }];

const withRetryAfter = (responses: OpenApi.OpenAPISpecResponses) => {
  const throttled = responses[429];
  return throttled
    ? {
        ...responses,
        429: {
          ...throttled,
          headers: {
            "Retry-After": {
              description: "Seconds to wait before retrying.",
              schema: { type: "integer", minimum: 1 },
            },
          },
        },
      }
    : responses;
};

const securePaths = (paths: Record<string, OpenApi.OpenAPISpecPathItem>) =>
  Object.fromEntries(
    Object.entries(paths).map(([path, operations]) => [
      path,
      Object.fromEntries(
        Object.entries(operations).map(([method, operation]) => [
          method,
          {
            ...operation,
            security: AGENT_SECURITY,
            responses: withRetryAfter(operation.responses),
          },
        ])
      ),
    ])
  );

export const withAgentSecurity = (spec: Record<string, unknown>) => ({
  ...spec,
  paths: securePaths(spec.paths as Record<string, OpenApi.OpenAPISpecPathItem>),
  components: {
    ...(spec.components as Record<string, unknown> | undefined),
    securitySchemes: {
      apiKey: {
        type: "apiKey",
        in: "header",
        name: API_KEY_HEADER,
        description: `An Avazal API key (${API_KEY_EXAMPLE}) created in Settings → API keys.`,
      },
      bearer: {
        type: "http",
        scheme: "bearer",
        description: `The same API key sent as \`Authorization: Bearer ${API_KEY_EXAMPLE}\`.`,
      },
    },
  },
  security: AGENT_SECURITY,
});
