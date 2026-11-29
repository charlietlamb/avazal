import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { Verdict } from "@avazal/schema/ambient/verdict";
import type { HomeAsk } from "@avazal/schema/assistant/home-model";
import type {
  OwedCounts,
  OwedCursor,
  OwedGroup,
  OwedItem,
} from "@avazal/schema/assistant/owed";
import { type Member, MemberId } from "@avazal/schema/principal";
import { DateTime } from "effect";
import type { Claim } from "../../domain/assistant/owed";
import type { OwedDetail } from "../../repositories/assistant/owed-details";
import type { OwedCandidate } from "../../repositories/assistant/owed-store";

export interface Judged {
  readonly candidate: OwedCandidate;
  readonly group: OwedGroup;
  readonly verdict: Verdict;
}

export const claimOf = (viewer: Member, claimedBy: string | null): Claim => {
  if (claimedBy === null) {
    return "nobody";
  }
  return claimedBy === viewer.memberId ? "viewer" : "someone_else";
};

export const cursorOf = (candidate: OwedCandidate): OwedCursor => ({
  askedAt: DateTime.unsafeFromDate(candidate.askedAt),
  messageId: candidate.ref.id,
});

export const NO_COUNTS: OwedCounts = { yours: 0, customers: 0, urgent: 0 };

export const addCounts = (
  total: OwedCounts,
  judged: readonly Judged[]
): OwedCounts => {
  const counted = judged.filter(
    ({ candidate, group }) => group === "yours" || candidate.claimedBy === null
  );
  return {
    yours:
      total.yours + counted.filter(({ group }) => group === "yours").length,
    customers:
      total.customers +
      counted.filter(({ group }) => group === "customers").length,
    urgent:
      total.urgent +
      counted.filter(({ verdict }) => verdict.priority === "urgent").length,
  };
};

export interface ItemParts {
  readonly claimerName: string | undefined;
  readonly detail: OwedDetail;
  readonly judged: Judged;
  readonly title: string;
}

export const askOf = (
  ref: MessageRef,
  detail: OwedDetail,
  title: string
): HomeAsk => ({
  ref,
  conversationName: title,
  ...(detail.conversationKind === undefined
    ? {}
    : { conversationKind: detail.conversationKind }),
  ...(detail.permalink === undefined ? {} : { permalink: detail.permalink }),
  author: {
    name: detail.author.name,
    external:
      detail.author.kind === "external" || detail.author.kind === "guest",
    ...(detail.author.workspace === undefined
      ? {}
      : { workspace: detail.author.workspace }),
  },
  preview: detail.preview,
});

export const owedItem = ({
  claimerName,
  detail,
  judged: { candidate, group, verdict },
  title,
}: ItemParts): OwedItem | null => {
  if (verdict.owed === null) {
    return null;
  }
  return {
    ...askOf(candidate.ref, detail, title),
    ...(candidate.threadRootId === null
      ? {}
      : { threadId: candidate.threadRootId }),
    askedAt: DateTime.unsafeFromDate(candidate.askedAt),
    group,
    reason: verdict.owed,
    urgent: verdict.priority === "urgent",
    ...(candidate.claimedBy === null
      ? {}
      : {
          claimedBy: {
            memberId: MemberId.make(candidate.claimedBy),
            name: claimerName ?? "A teammate",
          },
        }),
    stage: candidate.stage,
  };
};
