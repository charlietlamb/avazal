import { excerpt } from "./facts/excerpt";
import type { Address, MessageFacts } from "./facts/facts";
import { neutralizeInstructions } from "./prompts/neutralize";

const BODY_EXCERPT_CHARS = 4000;
const EARLIER_EXCERPT_CHARS = 400;
export const EARLIER_MESSAGES = 3;

export type OwnerIn = "to" | "cc" | "none";

const formatAddress = (address: Address) =>
  address.name === undefined
    ? address.email
    : `${address.name} <${address.email}>`;

const ownerIn = (facts: MessageFacts): OwnerIn => {
  const owner = new Set(
    [facts.owner.email, ...facts.ownerAliases].map((email) =>
      email.toLowerCase()
    )
  );
  const isOwner = (address: Address) => owner.has(address.email.toLowerCase());
  if (facts.to.some(isOwner)) {
    return "to";
  }
  return facts.cc.some(isOwner) ? "cc" : "none";
};

export const jevState = (facts: MessageFacts) => ({
  account_owner: formatAddress(facts.owner),
  relationship: {
    is_known_contact: facts.relationship.isKnownContact,
    sender_reply_count: facts.relationship.senderReplyCount,
    user_started_thread: facts.relationship.userStartedThread,
  },
  email: {
    from: formatAddress(facts.from),
    to: facts.to.map(formatAddress),
    cc: facts.cc.map(formatAddress),
    owner_in: ownerIn(facts),
    subject: neutralizeInstructions(facts.subject),
    snippet: neutralizeInstructions(facts.snippet),
    body_excerpt: excerpt(facts.body, BODY_EXCERPT_CHARS),
  },
  thread: {
    owner_sent_last: facts.thread.ownerSentLast,
    messages_before_email: facts.thread.earlier
      .slice(-EARLIER_MESSAGES)
      .map((message) => ({
        from_owner: message.fromOwner,
        from: message.from,
        body_excerpt: excerpt(message.body, EARLIER_EXCERPT_CHARS),
      })),
  },
});
