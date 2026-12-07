import { ChatRejected } from "@avazal/schema/chat/api/chat";
import {
  AccessPending,
  NoOrganization,
  RateLimited,
  ReconnectRequired,
  ServerError,
  ServerUnreachable,
} from "@avazal/schema/errors";
import { NoMailbox } from "@avazal/schema/mail/api/compose";
import { InvalidRecipients } from "@avazal/schema/mail/api/drafts";
import { AlreadySent } from "@avazal/schema/mail/api/outbox";
import {
  AttachmentsTooLarge,
  InvalidAttachment,
} from "@avazal/schema/mail/content/attachment";
import { InvalidSendTime } from "@avazal/schema/mail/sending/outbox";
import { InvalidSender } from "@avazal/schema/mail/sending/send-as";
import { DomainIneligible, DomainTaken } from "@avazal/schema/organization";
import { FeatureOff } from "@avazal/schema/workspace-features";
import { Option, Schema } from "effect";
import { fromStatus, type Received } from "@/errors/app-error-status";
import { LedgerError } from "@/ledger/api/ledger-error";
import { AuthRequestError } from "@/lib/auth/auth-result";
import { SlackRequestFailed } from "@/lib/desktop/ask-slack";
import { ApiError } from "@/lib/network/api";

const Context = {
  message: Schema.NullOr(Schema.String),
  traceId: Schema.NullOr(Schema.String),
};

const plain = <const Tag extends string>(tag: Tag) =>
  Schema.TaggedStruct(tag, Context);

export const AppError = Schema.Union(
  plain("Unauthorized"),
  plain("Forbidden"),
  plain("NotFound"),
  plain("BadRequest"),
  plain("Conflict"),
  plain("NoOrganization"),
  plain("AccessPending"),
  plain("FeatureOff"),
  plain("ReconnectRequired"),
  plain("NoMailbox"),
  plain("AlreadySent"),
  plain("InvalidSendTime"),
  plain("InvalidSender"),
  plain("AttachmentsTooLarge"),
  plain("InvalidAttachment"),
  Schema.TaggedStruct("InvalidRecipients", {
    ...Context,
    invalid: Schema.Array(Schema.String),
  }),
  Schema.TaggedStruct("RateLimited", {
    ...Context,
    retryAfterSeconds: Schema.NullOr(Schema.Number),
  }),
  plain("Network"),
  plain("ServerUnreachable"),
  plain("ServerError"),
  plain("DomainIneligible"),
  plain("DomainTaken"),
  plain("ChatRejected"),
  Schema.TaggedStruct("Unknown", {
    ...Context,
    serverTag: Schema.NullOr(Schema.String),
  })
);
export type AppError = typeof AppError.Type;
export type AppErrorTag = AppError["_tag"];

const HttpApiDecodeError = Schema.TaggedStruct("HttpApiDecodeError", {
  message: Schema.String,
});

const decodeKnown = Schema.decodeUnknownOption(
  Schema.Union(
    Schema.TaggedStruct("Unauthorized", {
      message: Schema.optional(Schema.String),
    }),
    Schema.TaggedStruct("Forbidden", {
      message: Schema.optional(Schema.String),
    }),
    Schema.TaggedStruct("NotFound", {
      message: Schema.optional(Schema.String),
    }),
    NoOrganization,
    AccessPending,
    FeatureOff,
    ReconnectRequired,
    RateLimited,
    ServerError,
    ServerUnreachable,
    NoMailbox,
    AlreadySent,
    InvalidSendTime,
    InvalidRecipients,
    InvalidSender,
    AttachmentsTooLarge,
    InvalidAttachment,
    DomainIneligible,
    DomainTaken,
    ChatRejected,
    HttpApiDecodeError
  )
);

const decodeTagged = Schema.decodeUnknownOption(
  Schema.Struct({
    _tag: Schema.String,
    message: Schema.optional(Schema.String),
    traceId: Schema.optional(Schema.String),
  })
);

type KnownBody = Option.Option.Value<ReturnType<typeof decodeKnown>>;

const fromKnown = (body: KnownBody, received: Received): AppError => {
  switch (body._tag) {
    case "HttpApiDecodeError":
      return { _tag: "BadRequest", ...received };
    case "RateLimited":
      return {
        _tag: "RateLimited",
        ...received,
        retryAfterSeconds: body.retryAfterSeconds,
      };
    case "InvalidRecipients":
      return { _tag: "InvalidRecipients", ...received, invalid: body.invalid };
    case "ChatRejected": {
      const context = { ...received, message: body.reason };
      if (body.reconnect) {
        return { _tag: "ReconnectRequired", ...context };
      }
      if (
        body.code === "not_visible" ||
        body.reason === "Slack can no longer see this"
      ) {
        return { _tag: "Forbidden", ...context };
      }
      if (
        body.code === "rate_limited" ||
        body.retryAfterSeconds !== undefined
      ) {
        return {
          _tag: "RateLimited",
          ...context,
          retryAfterSeconds: body.retryAfterSeconds ?? null,
        };
      }
      return { _tag: "ChatRejected", ...context };
    }
    default:
      return { _tag: body._tag, ...received };
  }
};

const fromBody = (body: unknown, traceId: string | null) =>
  Option.map(decodeTagged(body), (tagged) => {
    const received = {
      message: tagged.message ?? null,
      traceId: traceId ?? tagged.traceId ?? null,
    };
    return Option.match(decodeKnown(body), {
      onSome: (known) => fromKnown(known, received),
      onNone: (): AppError => ({
        _tag: "Unknown",
        ...received,
        serverTag: tagged._tag,
      }),
    });
  });

const AUTH_STATUSES: ReadonlySet<number> = new Set([401, 403, 404]);

const SLACK_ACCESS: Readonly<
  Record<string, "Forbidden" | "ReconnectRequired">
> = {
  "no Slack session": "ReconnectRequired",
  invalid_auth: "ReconnectRequired",
  token_revoked: "ReconnectRequired",
  account_inactive: "ReconnectRequired",
  not_authed: "ReconnectRequired",
  not_visible: "Forbidden",
  missing_scope: "Forbidden",
  channel_not_found: "Forbidden",
  not_in_channel: "Forbidden",
  restricted_action: "Forbidden",
};

const FETCH_FAILED = /fetch|network|load failed/i;

const unknownError = (message: string | null): AppError => ({
  _tag: "Unknown",
  message,
  traceId: null,
  serverTag: null,
});

export const toAppError = (error: unknown): AppError => {
  if (error instanceof ApiError || error instanceof LedgerError) {
    const byStatus = () =>
      fromStatus(error.status, { message: null, traceId: error.traceId });
    const fromServer = Option.getOrElse(
      fromBody(error.body, error.traceId),
      byStatus
    );
    return fromServer._tag === "Unknown" && AUTH_STATUSES.has(error.status)
      ? byStatus()
      : fromServer;
  }
  if (error instanceof AuthRequestError) {
    return fromStatus(error.status, { message: error.message, traceId: null });
  }
  if (error instanceof SlackRequestFailed) {
    return {
      _tag: SLACK_ACCESS[error.failure.reason] ?? "ChatRejected",
      message: error.message,
      traceId: null,
    };
  }
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return { _tag: "Network", message: error.message, traceId: null };
  }
  if (error instanceof TypeError && FETCH_FAILED.test(error.message)) {
    return { _tag: "Network", message: error.message, traceId: null };
  }
  return Option.getOrElse(fromBody(error, null), () =>
    unknownError(error instanceof Error ? error.message : null)
  );
};
