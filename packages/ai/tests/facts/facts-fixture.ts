import type { MessageFacts } from "../../src/domain/facts/facts";

export const personFacts: MessageFacts = {
  messageId: "mmsg_person",
  owner: { email: "owner@acme.test", name: "Olive Owner" },
  ownerAliases: [],
  from: { email: "maya@fund.example", name: "Maya" },
  to: [{ email: "owner@acme.test", name: "Olive Owner" }],
  cc: [],
  subject: "Term sheet",
  snippet: "Can you sign by Friday?",
  body: "Hi Olive,\n\nCan you sign the term sheet by Friday?\n\nThanks,\nMaya",
  headers: { "message-id": "<a1@fund.example>" },
  gmailLabels: ["INBOX", "UNREAD", "CATEGORY_PERSONAL"],
  deliveryReport: false,
  relationship: {
    isKnownContact: true,
    senderReplyCount: 4,
    userStartedThread: false,
  },
  thread: { ownerSentLast: false, earlier: [] },
};

export const factsWith = (changes: Partial<MessageFacts>): MessageFacts => ({
  ...personFacts,
  ...changes,
});
