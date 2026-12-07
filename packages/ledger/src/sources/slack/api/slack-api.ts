import { Context, type Effect, type Redacted, Schema } from "effect";

export class SlackApiError extends Schema.TaggedError<SlackApiError>()(
  "SlackApiError",
  {
    method: Schema.String,
    code: Schema.String,
    retryAfterSeconds: Schema.optional(Schema.Number),
  }
) {}

export class SlackUnreachable extends Schema.TaggedError<SlackUnreachable>()(
  "SlackUnreachable",
  { method: Schema.String }
) {}

export class PersonalWriteRefused extends Schema.TaggedError<PersonalWriteRefused>()(
  "PersonalWriteRefused",
  { method: Schema.String }
) {}

export type SlackFailure = SlackApiError | SlackUnreachable;

export type SlackParams = Readonly<Record<string, string | number | boolean>>;

export interface SlackRequest<A, I> {
  readonly auth:
    | { readonly _tag: "user"; readonly token: Redacted.Redacted }
    | {
        readonly _tag: "client";
        readonly id: string;
        readonly secret: Redacted.Redacted;
      };
  readonly json?: unknown;
  readonly method: string;
  readonly params?: SlackParams;
  readonly response: Schema.Schema<A, I>;
  readonly sourceId: string | undefined;
}

export class SlackApi extends Context.Tag("@avazal/ledger/SlackApi")<
  SlackApi,
  {
    readonly call: <A, I>(
      request: SlackRequest<A, I>
    ) => Effect.Effect<A, SlackFailure>;
  }
>() {}

const ACCESS_LOST = new Set([
  "channel_not_found",
  "not_in_channel",
  "missing_scope",
]);
const REVOKED = new Set(["invalid_auth", "account_inactive", "token_revoked"]);

export const isSlackFailure = (error: {
  readonly _tag: string;
}): error is SlackFailure =>
  error._tag === "SlackApiError" || error._tag === "SlackUnreachable";

export const isAccessLost = (error: SlackFailure) =>
  error._tag === "SlackApiError" && ACCESS_LOST.has(error.code);

export const isRevoked = (error: SlackFailure) =>
  error._tag === "SlackApiError" && REVOKED.has(error.code);
