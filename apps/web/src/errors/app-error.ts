import {
  AttachmentsTooLarge,
  InvalidAttachment,
} from "@avazal/schema/attachment";
import { SendBlock } from "@avazal/schema/deliverability";
import {
  AccessPending,
  NoOrganization,
  PermissionRequired,
  RateLimited,
  ReconnectRequired,
  ServerError,
  ServerUnreachable,
} from "@avazal/schema/errors";
import {
  InvalidRecipients,
  LabelLimitReached,
  LabelNameTaken,
  NoMailbox,
} from "@avazal/schema/mail";
import { DomainIneligible, DomainTaken } from "@avazal/schema/organization";
import { InvalidSendTime } from "@avazal/schema/outbox";
import { AlreadySent } from "@avazal/schema/outbox-api";
import { InvalidSender } from "@avazal/schema/send-as";
import {
  AttachmentBlocked,
  RecipientSuppressed,
  SenderAuthFailing,
  SendLimitReached,
  SendNeedsConfirmation,
} from "@avazal/schema/send-errors";
import { Option, Schema } from "effect";
import { AuthRequestError } from "@/lib/auth-client";
import { MailRequestError } from "@/mail/mail-api";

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
  plain("LabelLimitReached"),
  plain("LabelNameTaken"),
  plain("DomainIneligible"),
  plain("DomainTaken"),
  plain("RecipientSuppressed"),
  plain("SenderAuthFailing"),
  plain("SendLimitReached"),
  plain("AttachmentBlocked"),
  plain("PermissionRequired"),
  Schema.TaggedStruct("SendNeedsConfirmation", {
    ...Context,
    blocks: Schema.Array(SendBlock),
  }),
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
    NoOrganization,
    AccessPending,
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
    LabelLimitReached,
    LabelNameTaken,
    DomainIneligible,
    DomainTaken,
    RecipientSuppressed,
    SenderAuthFailing,
    SendLimitReached,
    AttachmentBlocked,
    PermissionRequired,
    SendNeedsConfirmation,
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

interface Received {
  readonly message: string | null;
  readonly traceId: string | null;
}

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
    case "SendNeedsConfirmation":
      return {
        _tag: "SendNeedsConfirmation",
        ...received,
        blocks: body.blocks,
      };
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

type StatusTag =
  | "BadRequest"
  | "Unauthorized"
  | "Forbidden"
  | "NotFound"
  | "Conflict"
  | "ServerUnreachable"
  | "ServerError";

const BY_STATUS: Readonly<Record<number, StatusTag>> = {
  400: "BadRequest",
  401: "Unauthorized",
  403: "Forbidden",
  404: "NotFound",
  409: "Conflict",
  502: "ServerUnreachable",
  503: "ServerUnreachable",
  504: "ServerUnreachable",
};

const fromStatus = (status: number, received: Received): AppError => {
  if (status === 429) {
    return { _tag: "RateLimited", ...received, retryAfterSeconds: null };
  }
  const tag: StatusTag | null =
    BY_STATUS[status] ?? (status >= 500 ? "ServerError" : null);
  return tag === null
    ? { _tag: "Unknown", ...received, serverTag: null }
    : { _tag: tag, ...received };
};

const AUTH_STATUSES: ReadonlySet<number> = new Set([401, 403, 404]);

const FETCH_FAILED = /fetch|network|load failed/i;

const unknownError = (message: string | null): AppError => ({
  _tag: "Unknown",
  message,
  traceId: null,
  serverTag: null,
});

export const toAppError = (error: unknown): AppError => {
  if (error instanceof MailRequestError) {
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
