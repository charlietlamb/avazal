import type { ComposeDraftId, DraftId } from "@avazal/schema/mail/ai";
import { Attachment } from "@avazal/schema/mail/content/attachment";
import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import {
  EmailAddress,
  type Recipient,
  RecipientInput,
} from "@avazal/schema/mail/sending/recipient";
import { markdownWith } from "@avazal/schema/public/body";
import { Unsupported } from "@avazal/schema/public/errors";
import { Effect, Schema } from "effect";

export const asCompose = (id: string) => id as ComposeDraftId;
export const asDraft = (id: string) => id as DraftId;
export const asOutbox = (id: string) => id as OutboxId;

export const TAKES = "an email draft (mdrf_, mcmp_) or scheduled email (mout_)";

const decode =
  <A, I>(schema: Schema.Schema<A, I>) =>
  (value: unknown) =>
    Schema.decodeUnknown(schema)(value).pipe(
      Effect.mapError((error) => new Unsupported({ message: error.message }))
    );

export const addresses = decode(Schema.Array(RecipientInput));
export const address = decode(EmailAddress);
export const attachments = decode(Schema.Array(Attachment));

export const bodyOf = (body: {
  readonly text?: string;
  readonly content?: Parameters<ReturnType<typeof markdownWith>>[0];
}) =>
  body.text ??
  (body.content === undefined ? undefined : markdownWith([])(body.content));

export const recipientsOr = (
  given: readonly string[] | undefined,
  current: readonly Recipient[]
) => (given === undefined ? Effect.succeed(current) : addresses(given));
