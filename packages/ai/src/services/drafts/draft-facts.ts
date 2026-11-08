import type { DraftBefore } from "@avazal/schema/mail/ai";
import { parseAddress } from "@avazal/schema/mail/sending/recipient";
import { displayName } from "../../domain/address";
import type {
  DraftFacts,
  DraftTrigger,
} from "../../domain/drafts/should-draft";
import { toPromptMessage } from "../../domain/prompts/prompt-thread";
import type {
  ContextMessage,
  DraftContext,
} from "../../repositories/drafts/draft-context";

export const toDraftFacts = (
  context: DraftContext,
  trigger: DraftTrigger,
  answering: string,
  ownerAliases: readonly string[],
  answerableSince: Date | null = null
): DraftFacts => ({
  trigger,
  answering,
  answeringSentAt:
    context.messages.find((message) => message.id === answering)
      ?.internalDate ?? new Date(0),
  answerableSince,
  ownerEmails: [context.owner.email, ...ownerAliases],
  draftsEnabled: context.settings.draftsEnabled,
  latestInboundTab: context.latestInboundTab,
  contactThreads: context.contactThreads,
  currentDraftMessageId: context.draft?.messageId ?? null,
  messages: context.messages.map((message) => ({
    id: message.id,
    fromOwner: message.fromOwner,
    to: message.toAddress,
  })),
});

export const draftBefore = (message: ContextMessage): DraftBefore => ({
  messageId: message.id,
  from: displayName(parseAddress(message.fromAddress)),
  at: message.internalDate,
});

export const promptThread = (context: DraftContext) =>
  context.messages.map((message) =>
    toPromptMessage({
      at: message.internalDate,
      fromAddress: message.fromAddress,
      fromOwner: message.fromOwner,
      text: message.text ?? message.snippet,
    })
  );
