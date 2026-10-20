import { SecretBox } from "@avazal/auth/secret-box";
import { Database } from "@avazal/db/client";
import { toMailAccountId } from "@avazal/mail/account";
import { ForwardAttachments } from "@avazal/mail/forward-attachments";
import type { ProviderError } from "@avazal/mail/mail-provider";
import type { Session } from "@avazal/schema/mail";
import type { ComposeDraft } from "@avazal/schema/mail-ai";
import { Context, Data, Effect, Layer } from "effect";
import type { SenderMailboxMissing } from "../domain/compose-errors";
import { forwardBody, forwardSubject } from "../domain/forward-message";
import { forwardSource } from "../repositories/forward-source";
import { Compose } from "./compose";

export class ForwardSourceMissing extends Data.TaggedError(
  "ForwardSourceMissing"
) {}

export interface ForwardComposeShape {
  readonly forward: (
    actor: Session,
    messageId: string,
    timeZone: string
  ) => Effect.Effect<
    ComposeDraft,
    ForwardSourceMissing | SenderMailboxMissing | ProviderError
  >;
}

export class ForwardCompose extends Context.Tag("@avazal/ai/ForwardCompose")<
  ForwardCompose,
  ForwardComposeShape
>() {}

const make = Effect.gen(function* () {
  const db = yield* Database;
  const box = yield* SecretBox;
  const attachments = yield* ForwardAttachments;
  const compose = yield* Compose;

  const forward = Effect.fn("ForwardCompose.forward")(
    function* (actor: Session, messageId: string, timeZone: string) {
      const source = yield* Effect.promise(() =>
        forwardSource(db, actor.organizationId, messageId)
      );
      if (source === undefined) {
        return yield* new ForwardSourceMissing();
      }
      const accountId = toMailAccountId(source.accountId);
      const text =
        source.sealedText === null
          ? source.snippet
          : yield* box.open(source.sealedText).pipe(Effect.orDie);
      const files = yield* attachments.collect(actor, {
        accountId,
        providerMessageId: source.providerMessageId,
      });
      return yield* compose.create(actor, {
        accountId,
        from: null,
        to: [],
        cc: [],
        bcc: [],
        subject: forwardSubject(source.subject),
        body: forwardBody(
          {
            from: source.fromAddress,
            to: source.toAddress,
            cc: source.ccAddress,
            sentAt: source.internalDate,
            subject: source.subject,
            text,
          },
          timeZone
        ),
        attachments: files,
      });
    },
    (effect, actor, messageId) =>
      Effect.annotateLogs(effect, {
        organizationId: actor.organizationId,
        messageId,
      })
  );

  return ForwardCompose.of({ forward });
});

export const ForwardComposeLive = Layer.effect(ForwardCompose, make);
