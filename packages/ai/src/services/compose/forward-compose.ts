import type { ProviderError } from "@avazal/mail/ports/mail-provider";
import { ForwardAttachments } from "@avazal/mail/services/attachments/forward-attachments";
import type { ComposeCreate } from "@avazal/schema/mail/ai";
import { toMailAccountId } from "@avazal/schema/mail/events";
import type { Session } from "@avazal/schema/principal";
import { Context, Data, Effect, Layer } from "effect";
import {
  forwardBody,
  forwardSubject,
} from "../../domain/compose/forward-message";
import { makeForwardSource } from "../../repositories/compose/forward-source";

export class ForwardSourceMissing extends Data.TaggedError(
  "ForwardSourceMissing"
) {}

export interface ForwardComposeShape {
  readonly forward: (
    actor: Session,
    messageId: string,
    timeZone: string
  ) => Effect.Effect<ComposeCreate, ForwardSourceMissing | ProviderError>;
}

export class ForwardCompose extends Context.Tag("@avazal/ai/ForwardCompose")<
  ForwardCompose,
  ForwardComposeShape
>() {}

const make = Effect.gen(function* () {
  const forwardSource = yield* makeForwardSource;
  const attachments = yield* ForwardAttachments;

  const forward = Effect.fn("ForwardCompose.forward")(
    function* (actor: Session, messageId: string, timeZone: string) {
      const source = yield* forwardSource(actor, messageId);
      if (source === undefined) {
        return yield* new ForwardSourceMissing();
      }
      const accountId = toMailAccountId(source.accountId);
      const files = yield* attachments.collect(actor, {
        accountId,
        providerMessageId: source.providerMessageId,
      });
      return {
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
            text: source.text ?? source.snippet,
          },
          timeZone
        ),
        attachments: files,
      } satisfies ComposeCreate;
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
