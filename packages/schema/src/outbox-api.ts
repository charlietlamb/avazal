import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "./mail";
import { ComposeDraft, ThreadDraft } from "./mail-ai";
import { OutboxId, OutboxSource, OutboxStatus, SendFailure } from "./outbox";
import { Recipient } from "./recipient";

export const ScheduledSend = Schema.Struct({
  id: OutboxId,
  accountId: Schema.String,
  source: OutboxSource,
  sourceId: Schema.String,
  status: OutboxStatus,
  sendAt: Schema.Date,
  subject: Schema.String,
  to: Schema.Array(Recipient),
  error: Schema.NullOr(SendFailure),
});
export type ScheduledSend = typeof ScheduledSend.Type;

export const RestoredDraft = Schema.Union(
  Schema.Struct({
    source: Schema.Literal("compose"),
    draft: ComposeDraft,
  }),
  Schema.Struct({
    source: Schema.Literal("draft"),
    threadId: Schema.String,
    draft: ThreadDraft,
  })
);
export type RestoredDraft = typeof RestoredDraft.Type;

export class AlreadySent extends Schema.TaggedError<AlreadySent>()(
  "AlreadySent",
  {
    message: Schema.optionalWith(Schema.String, {
      default: () => "This email already left the outbox",
    }),
    status: OutboxStatus,
  },
  HttpApiSchema.annotations({ status: 409 })
) {}

const OutboxPath = Schema.Struct({ outboxId: OutboxId });

export class OutboxApi extends HttpApiGroup.make("outbox")
  .add(
    HttpApiEndpoint.post("cancel", "/v1/mail/outbox/:outboxId/cancel")
      .setPath(OutboxPath)
      .addSuccess(RestoredDraft)
      .addError(HttpApiError.NotFound)
      .addError(AlreadySent)
  )
  .add(
    HttpApiEndpoint.get("scheduled", "/v1/mail/outbox")
      .setUrlParams(Schema.Struct({ status: Schema.Literal("scheduled") }))
      .addSuccess(Schema.Array(ScheduledSend))
  )
  .middleware(Authentication) {}
