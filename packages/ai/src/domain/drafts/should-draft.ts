import { latestInbound } from "@avazal/mail/domain/replies/reply";
import type { Tab } from "@avazal/schema/mail/ai";
import { parseAddressList } from "@avazal/schema/mail/sending/recipient";
import { Data } from "effect";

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
  readonly contactThreads: number;
  readonly currentDraftMessageId: string | null;
  readonly draftsEnabled: boolean;
  readonly latestInboundTab: Tab | null;
  readonly messages: readonly DraftFactsMessage[];
  readonly ownerEmails: readonly string[];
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
  const owner = new Set(facts.ownerEmails.map((email) => email.toLowerCase()));
  return parseAddressList(inbound.to).some(({ email }) => owner.has(email));
};

const RULES: readonly Rule[] = [
  {
    reason: "owner_sent_last",
    triggers: AUTOMATIC_ONLY,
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
    blocks: (facts) => facts.contactThreads === 0,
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

export const shouldDraft = (facts: DraftFacts): DraftDecision => {
  const last = facts.messages.at(-1);
  if (facts.trigger === "requested" && last?.fromOwner === true) {
    return DraftDecision.Write({ messageId: last.id });
  }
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
