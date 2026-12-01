import type { DraftRecipients } from "@avazal/schema/mail/ai";

export type ReplyMode = "reply" | "all";

const count = ({ cc, to }: DraftRecipients) => to.length + cc.length;

export const hasReplyChoice = (full: DraftRecipients) => count(full) > 1;

export const replyModeOf = (current: DraftRecipients): ReplyMode =>
  count(current) > 1 ? "all" : "reply";

export const recipientsFor = (
  mode: ReplyMode,
  full: DraftRecipients
): DraftRecipients =>
  mode === "all" ? full : { to: [...full.to, ...full.cc].slice(0, 1), cc: [] };
