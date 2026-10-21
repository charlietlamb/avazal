import { type ReplyRecipients, replyRecipients } from "@avazal/mail/reply";
import { SendAs } from "@avazal/mail/send-as";
import { replyAlias } from "@avazal/mail/send-as-domain";
import type { ThreadDraft } from "@avazal/schema/mail-ai";
import { formatAddress } from "@avazal/schema/recipient";
import { Array as Arr, Effect } from "effect";
import type { DraftContext } from "../repositories/draft-context";

const draftRecipients = (recipients: ReplyRecipients) => ({
  to: recipients.to.map(formatAddress),
  cc: recipients.cc.map(formatAddress),
});

export const makeThreadDraft = Effect.gen(function* () {
  const sendAs = yield* SendAs;
  return (context: DraftContext | undefined) =>
    Effect.gen(function* () {
      const draft = context?.draft;
      if (context === undefined || draft === undefined) {
        return null;
      }
      const aliases = yield* sendAs
        .aliases(context.accountId)
        .pipe(Effect.orElseSucceed(() => []));
      const signature = Arr.isNonEmptyReadonlyArray(aliases)
        ? replyAlias(aliases, context.messages).signature
        : null;
      const ownAddresses = [
        context.owner.email,
        ...aliases.map((alias) => alias.email),
      ];
      return {
        id: draft.id,
        status: draft.status,
        editedBody: draft.editedBody,
        attachments: draft.attachments,
        times: draft.proposedSlots && {
          slots: draft.proposedSlots.slots,
          taken: draft.proposedSlots.taken,
        },
        acceptance: draft.acceptance,
        regenerationFailedAt: draft.regenerationFailedAt,
        ...(context.sending === undefined ? {} : { sending: context.sending }),
        signature,
        recipients: draftRecipients(
          replyRecipients(ownAddresses, context.messages)
        ),
      } satisfies ThreadDraft;
    });
});
