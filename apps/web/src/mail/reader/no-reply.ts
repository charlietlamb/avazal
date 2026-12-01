import type { ThreadMessage } from "@avazal/schema/mail/ai";

const NO_REPLY_LOCAL =
  /^(?:no[-_.]?reply|do[-_.]?not[-_.]?reply|mailer-daemon)/i;

export const isNoReply = (email: string) =>
  NO_REPLY_LOCAL.test(email.split("@")[0] ?? "");

export const canReply = (messages: readonly ThreadMessage[]) => {
  const inbound = messages.findLast((message) => !message.fromOwner);
  return inbound === undefined || !isNoReply(inbound.fromEmail);
};
