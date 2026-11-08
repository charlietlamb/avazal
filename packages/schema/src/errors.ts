import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { ChatProviderId } from "./chat/ids";
import { Capability } from "./mail/sending/deliverability";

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
  HttpApiSchema.annotations({ status: 403 })
) {}

export class ReconnectRequired extends Schema.TaggedError<ReconnectRequired>()(
  "ReconnectRequired",
  { message: messageOr("Gmail needs reconnecting") },
  HttpApiSchema.annotations({ status: 409 })
) {}

export class RateLimited extends Schema.TaggedError<RateLimited>()(
  "RateLimited",
  {
    message: messageOr("Gmail is rate limiting requests"),
    retryAfterSeconds: Schema.Number,
  },
  HttpApiSchema.annotations({ status: 429 })
) {}

export class ServerError extends Schema.TaggedError<ServerError>()(
  "ServerError",
  {
    message: messageOr("Something went wrong on our side"),
    traceId: Schema.String,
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

export const CONNECT_RESULT_PATH = "/settings/mailboxes";

export const CHAT_CONNECT_RESULT_PATH = "/chat";

const PERMISSIONS_RESULT_PATH = "/settings/sending-health";

export const ConnectFailure = Schema.Literal(
  "no_organization",
  "mailbox_not_created",
  "wrong_account",
  "slack_guest"
);
export type ConnectFailure = typeof ConnectFailure.Type;

export const permissionResultPath = (capability: Capability) =>
  capability === "postmaster" ? PERMISSIONS_RESULT_PATH : CONNECT_RESULT_PATH;

const isChatProvider = Schema.is(ChatProviderId);

export const connectResultPath = (code: string, providerId: string) => {
  if (isChatProvider(providerId) || providerId === "slack-connect") {
    return CHAT_CONNECT_RESULT_PATH;
  }
  return code === "wrong_account"
    ? PERMISSIONS_RESULT_PATH
    : CONNECT_RESULT_PATH;
};

export class PermissionRequired extends Schema.TaggedError<PermissionRequired>()(
  "PermissionRequired",
  {
    capability: Capability,
    message: messageOr("Avazal needs another Google permission"),
  },
  HttpApiSchema.annotations({ status: 403 })
) {}
