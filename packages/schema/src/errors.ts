import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";

const messageOr = (fallback: string) =>
  Schema.optionalWith(Schema.String, { default: () => fallback });

export class NoOrganization extends Schema.TaggedError<NoOrganization>()(
  "NoOrganization",
  { message: messageOr("This account has no workspace") },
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

export const CONNECT_RESULT_PATH = "/settings/mailboxes";

export const ConnectFailure = Schema.Literal(
  "no_organization",
  "mailbox_not_created"
);
export type ConnectFailure = typeof ConnectFailure.Type;
