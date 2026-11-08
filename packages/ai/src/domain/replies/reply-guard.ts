import type { DraftStatus } from "@avazal/schema/mail/ai";
import type { DraftConflictReason } from "../drafts/draft-errors";

export interface GuardedMessage {
  readonly fromOwner: boolean;
  readonly id: string;
}

export const ownerRepliedSince = (
  messages: readonly GuardedMessage[],
  answeredMessageId: string
) => {
  const answered = messages.findIndex(
    (message) => message.id === answeredMessageId
  );
  return (
    answered === -1 ||
    messages.slice(answered + 1).some((message) => message.fromOwner)
  );
};

export const replyBlock = (
  draft: { readonly messageId: string; readonly status: DraftStatus },
  messages: readonly GuardedMessage[]
): DraftConflictReason | undefined => {
  switch (draft.status._tag) {
    case "Ready":
      return ownerRepliedSince(messages, draft.messageId)
        ? "superseded"
        : undefined;
    case "Stale":
      return "stale";
    case "Superseded":
      return "superseded";
    default:
      return "closed";
  }
};
