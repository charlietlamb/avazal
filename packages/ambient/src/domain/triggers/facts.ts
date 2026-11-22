import type { FilterKey } from "@avazal/schema/filters/matches-filter";
import type { TriggerFacts } from "./match";

export interface ChatPlace {
  readonly conversationId: string;
  readonly direct: boolean;
  readonly shared: boolean;
}

export interface ChatAuthor {
  readonly groupIds: readonly string[];
  readonly memberId: string | null;
  readonly orgId: string | null;
}

const keyOf = (id: string): FilterKey => ({ id, label: id });

export const chatFacts = (
  place: ChatPlace,
  author: ChatAuthor
): TriggerFacts => ({
  where: [
    place.conversationId,
    ...(place.direct ? ["@dms"] : []),
    ...(place.shared ? ["@slack-connect"] : []),
  ].map(keyOf),
  from: [
    ...(author.memberId === null ? [] : [`member:${author.memberId}`]),
    ...author.groupIds.map((id) => `team:${id}`),
    ...(author.orgId === null ? [] : [`org:${author.orgId}`]),
  ].map(keyOf),
});

export const MAIL_FACTS: TriggerFacts = { where: [keyOf("@email")], from: [] };
