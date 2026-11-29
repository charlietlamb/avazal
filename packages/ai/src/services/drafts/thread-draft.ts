import { replyAlias } from "@avazal/mail/domain/outbox/send-as";
import { SendAs } from "@avazal/mail/services/outbox/send-as";
import type { ThreadDraft } from "@avazal/schema/mail/ai";
import { Array as Arr, Effect, Option } from "effect";
import { draftRecipients } from "../../domain/drafts/draft-recipients";
import type {
  ContextMessage,
  DraftCard,
} from "../../repositories/drafts/draft-context";
import { aliasEmails, optionalAliases } from "../owner-aliases";

export const makeThreadDraft = Effect.gen(function* () {
  const sendAs = yield* SendAs;
  return (
    context: DraftCard | undefined,
    messages: readonly ContextMessage[]
  ) =>
    Effect.gen(function* () {
      const draft = context?.draft;
      if (context === undefined || draft === undefined) {
        return null;
      }
      const found = yield* optionalAliases(sendAs, context.accountId);
      const aliases = Option.getOrElse(found, () => []);
      const signature = Arr.isNonEmptyReadonlyArray(aliases)
        ? replyAlias(aliases, messages).signature
        : null;
      const ownAddresses = [context.owner.email, ...aliasEmails(found)];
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
        heldSend: context.held,
        signature,
        recipients: draftRecipients({
          draft,
          messages,
          ownAddresses,
        }),
      } satisfies ThreadDraft;
    });
});
