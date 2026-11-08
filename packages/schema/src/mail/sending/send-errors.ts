import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { SendBlock } from "./deliverability";

export class RecipientSuppressed extends Schema.TaggedError<RecipientSuppressed>()(
  "RecipientSuppressed",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 422 })
) {}

export class SenderAuthFailing extends Schema.TaggedError<SenderAuthFailing>()(
  "SenderAuthFailing",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 422 })
) {}

export class SendLimitReached extends Schema.TaggedError<SendLimitReached>()(
  "SendLimitReached",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 429 })
) {}

export class AttachmentBlocked extends Schema.TaggedError<AttachmentBlocked>()(
  "AttachmentBlocked",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 422 })
) {}

export class SendNeedsConfirmation extends Schema.TaggedError<SendNeedsConfirmation>()(
  "SendNeedsConfirmation",
  {
    message: Schema.optionalWith(Schema.String, {
      default: () => "Confirm before sending",
    }),
    blocks: Schema.Array(SendBlock),
  },
  HttpApiSchema.annotations({ status: 409 })
) {}
