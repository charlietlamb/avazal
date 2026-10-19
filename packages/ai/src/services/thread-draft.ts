import { type ReplyRecipients, replyRecipients } from "@avazal/mail/reply";
import type { ThreadDraft } from "@avazal/schema/mail-ai";
import { formatAddress } from "@avazal/schema/recipient";
import { Effect } from "effect";
import type { DraftContext } from "../repositories/draft-context";
import { MailSignatures } from "./mail-signatures";

const draftRecipients = (recipients: ReplyRecipients) => ({
  to: recipients.to.map(formatAddress),
  cc: recipients.cc.map(formatAddress),
});

export const makeThreadDraft = Effect.gen(function* () {
  const signatures = yield* MailSignatures;
  return (context: DraftContext | undefined) =>
    Effect.gen(function* () {
      const draft = context?.draft;
      if (context === undefined || draft === undefined) {
        return null;
      }
      const signature = yield* signatures
        .signature(context.accountId)
        .pipe(Effect.orElseSucceed(() => null));
      return {
        id: draft.id,
        status: draft.status,
        editedBody: draft.editedBody,
        regenerationFailedAt: draft.regenerationFailedAt,
        ...(context.sending === undefined ? {} : { sending: context.sending }),
        signature,
        recipients: draftRecipients(
          replyRecipients(context.owner.email, context.messages)
        ),
      } satisfies ThreadDraft;
    });
});
