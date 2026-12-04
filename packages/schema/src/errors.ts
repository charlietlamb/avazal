import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { ChatProviderId } from "./chat/ids";
import { WORKSPACE_PATHS } from "./public/workspace-path";

const messageOr = (fallback: string) =>
  Schema.optionalWith(Schema.String, { default: () => fallback });

export class NoOrganization extends Schema.TaggedError<NoOrganization>()(
  "NoOrganization",
  { message: messageOr("This account has no workspace") },
  HttpApiSchema.annotations({ status: 403 })
) {}

export class AccessPending extends Schema.TaggedError<AccessPending>()(
  "AccessPending",
  { message: messageOr("This workspace is on the waitlist") },
  [HttpApiSchema.annotations({ status: 403 }), { identifier: "AccessPending" }]
) {}

export class ReconnectRequired extends Schema.TaggedError<ReconnectRequired>()(
  "ReconnectRequired",
  { message: messageOr("The connection needs reconnecting") },
  HttpApiSchema.annotations({ status: 409 })
) {}

export class RateLimited extends Schema.TaggedError<RateLimited>()(
  "RateLimited",
  {
    message: messageOr("Too many requests right now"),
    retryAfterSeconds: Schema.Number,
  },
  HttpApiSchema.annotations({ status: 429 })
) {}

export class ServerError extends Schema.TaggedError<ServerError>()(
  "ServerError",
  {
    message: messageOr("Something went wrong on our side"),
    traceId: Schema.String.annotations({
      description: "The request trace ID, also sent in the x-trace-id header.",
    }),
  },
  HttpApiSchema.annotations({ status: 500 })
) {}

export class ServerUnreachable extends Schema.TaggedError<ServerUnreachable>()(
  "ServerUnreachable",
  { message: messageOr("The API server is not reachable") },
  HttpApiSchema.annotations({ status: 502 })
) {}

export const TRACE_ID_HEADER = "x-trace-id";

export const SIGN_IN_RESULT_PATH = "/";

export const CONNECT_RESULT_PATH = WORKSPACE_PATHS.mailboxes;

export const CHAT_CONNECT_RESULT_PATH = WORKSPACE_PATHS.chat;

export const ConnectFailure = Schema.Literal(
  "feature_off",
  "no_organization",
  "setup_failed",
  "wrong_account",
  "slack_guest"
);
export type ConnectFailure = typeof ConnectFailure.Type;

const isChatProvider = Schema.is(ChatProviderId);

export const connectResultPath = (providerId: string) => {
  if (providerId === "github-connect") {
    return WORKSPACE_PATHS.organization;
  }
  return isChatProvider(providerId) || providerId === "slack-connect"
    ? CHAT_CONNECT_RESULT_PATH
    : CONNECT_RESULT_PATH;
};
