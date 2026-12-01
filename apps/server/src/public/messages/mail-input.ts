import { AttachmentStore } from "@avazal/mail/services/attachments/attachment-store";
import type { ComposeDraftId, DraftId } from "@avazal/schema/mail/ai";
import {
  type Attachment,
  attachmentKey,
} from "@avazal/schema/mail/content/attachment";
import type { OutboxId } from "@avazal/schema/mail/sending/outbox";
import {
  EmailAddress,
  type Recipient,
  RecipientInput,
} from "@avazal/schema/mail/sending/recipient";
import { CurrentMember } from "@avazal/schema/principal";
import { markdownWith } from "@avazal/schema/public/body";
import { Unsupported } from "@avazal/schema/public/errors";
import type { AttachedFile } from "@avazal/schema/public/messages";
import { Effect, Option, Schema } from "effect";
import { unsupported } from "../target";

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

const addresses = decode(Schema.Array(RecipientInput));
export const address = decode(EmailAddress);
export const attachments = (files: readonly AttachedFile[]) =>
  Effect.gen(function* () {
    const store = yield* AttachmentStore;
    const member = yield* CurrentMember;
    return yield* Effect.forEach(files, ({ id, name }) => {
      const key = attachmentKey(member.organizationId, id);
      return Effect.flatMap(
        Effect.map(Effect.option(store.head(member, key)), Option.flatten),
        Option.match({
          onNone: () =>
            unsupported(
              `${id} isn't an upload. Upload the file with files_create first.`
            ),
          onSome: ({ contentType, size }): Effect.Effect<Attachment> =>
            Effect.succeed({ key, filename: name, contentType, size }),
        })
      );
    });
  });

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
