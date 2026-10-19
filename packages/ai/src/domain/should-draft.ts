import type { StoredTab } from "@avazal/schema/mail-ai";
import { Data } from "effect";
import { parseAddressList } from "./address";

export type DraftTrigger = "automatic" | "requested";

interface DraftFactsMessage {
  readonly fromOwner: boolean;
  readonly id: string;
  readonly to: string;
}

export interface DraftFacts {
  readonly answerableSince: Date | null;
  readonly answering: string;
  readonly answeringSentAt: Date;
  readonly currentDraftMessageId: string | null;
  readonly draftsEnabled: boolean;
  readonly latestInboundTab: StoredTab | null;
  readonly messages: readonly DraftFactsMessage[];
  readonly ownerEmail: string;
  readonly sentToSender: number;
  readonly trigger: DraftTrigger;
}

export type SkipReason =
  | "no_inbound"
  | "owner_sent_last"
  | "superseded"
  | "drafts_disabled"
  | "not_needs_reply"
  | "owner_not_in_to"
  | "unknown_sender"
  | "draft_exists"
  | "too_old";

export type DraftDecision = Data.TaggedEnum<{
  Write: { readonly messageId: string };
  Skip: { readonly reason: SkipReason };
}>;
export const DraftDecision = Data.taggedEnum<DraftDecision>();

interface Rule {
  readonly blocks: (facts: DraftFacts, inbound: DraftFactsMessage) => boolean;
  readonly reason: SkipReason;
  readonly triggers: ReadonlySet<DraftTrigger>;
}

const EVERY_TRIGGER = new Set<DraftTrigger>(["automatic", "requested"]);
const AUTOMATIC_ONLY = new Set<DraftTrigger>(["automatic"]);

const ownerInTo = (facts: DraftFacts, inbound: DraftFactsMessage) => {
  const owner = facts.ownerEmail.toLowerCase();
  return parseAddressList(inbound.to).some(({ email }) => email === owner);
};

const RULES: readonly Rule[] = [
  {
    reason: "owner_sent_last",
    triggers: EVERY_TRIGGER,
    blocks: (facts) => facts.messages.at(-1)?.fromOwner === true,
  },
  {
    reason: "superseded",
    triggers: EVERY_TRIGGER,
    blocks: (facts, inbound) => inbound.id !== facts.answering,
  },
  {
    reason: "drafts_disabled",
    triggers: AUTOMATIC_ONLY,
    blocks: (facts) => !facts.draftsEnabled,
  },
  {
    reason: "not_needs_reply",
    triggers: AUTOMATIC_ONLY,
    blocks: (facts) => facts.latestInboundTab !== "needs_reply",
  },
  {
    reason: "owner_not_in_to",
    triggers: AUTOMATIC_ONLY,
    blocks: (facts, inbound) => !ownerInTo(facts, inbound),
  },
  {
    reason: "unknown_sender",
    triggers: AUTOMATIC_ONLY,
    blocks: (facts) => facts.sentToSender === 0,
  },
  {
    reason: "draft_exists",
    triggers: AUTOMATIC_ONLY,
    blocks: (facts, inbound) => facts.currentDraftMessageId === inbound.id,
  },
  {
    reason: "too_old",
    triggers: AUTOMATIC_ONLY,
    blocks: (facts) =>
      facts.answerableSince !== null &&
      facts.answeringSentAt < facts.answerableSince,
  },
];

export const latestInbound = <M extends { readonly fromOwner: boolean }>(
  messages: readonly M[]
) => messages.findLast((message) => !message.fromOwner);

export const shouldDraft = (facts: DraftFacts): DraftDecision => {
  const inbound = latestInbound(facts.messages);
  if (inbound === undefined) {
    return DraftDecision.Skip({ reason: "no_inbound" });
  }
  const blocked = RULES.find(
    (rule) => rule.triggers.has(facts.trigger) && rule.blocks(facts, inbound)
  );
  return blocked === undefined
    ? DraftDecision.Write({ messageId: inbound.id })
    : DraftDecision.Skip({ reason: blocked.reason });
};
