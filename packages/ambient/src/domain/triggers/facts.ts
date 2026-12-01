import type { ChatAuthorKind } from "@avazal/chat/domain/rosters";
import {
  APP_SENDER,
  REPLY_PLACE,
} from "@avazal/schema/ambient/triggers/trigger";
import type { FilterKey } from "@avazal/schema/filters/matches-filter";
import type { TriggerFacts } from "./match";

export interface ChatPlace {
  readonly conversationId: string;
  readonly direct: boolean;
  readonly reply?: boolean;
  readonly shared: boolean;
}

export interface ChatAuthor {
  readonly groupIds: readonly string[];
  readonly kind: ChatAuthorKind;
  readonly memberId: string | null;
  readonly orgId: string | null;
}

export const EXTERNAL_SENDER = "external";

export const GUEST_SENDER = "guest";

export const DIRECT_KINDS: readonly string[] = ["dm", "group", "self"];

export const isDirectKind = (kind: string) => DIRECT_KINDS.includes(kind);

const OUTSIDE_KINDS: readonly ChatAuthorKind[] = ["external", "guest"];

const keyOf = (id: string): FilterKey => ({ id, label: id });

export const chatFacts = (
  place: ChatPlace,
  author: ChatAuthor
): TriggerFacts => ({
  where: [
    place.conversationId,
    ...(place.direct ? ["@dms"] : []),
    ...(place.shared ? ["@slack-connect"] : []),
    ...(place.reply === true ? [REPLY_PLACE] : []),
  ].map(keyOf),
  from: [
    ...(author.memberId === null ? [] : [`member:${author.memberId}`]),
    ...author.groupIds.map((id) => `team:${id}`),
    ...(author.orgId === null ? [] : [`org:${author.orgId}`]),
    ...(OUTSIDE_KINDS.includes(author.kind) ? [EXTERNAL_SENDER] : []),
    ...(author.kind === "guest" ? [GUEST_SENDER] : []),
    ...(author.kind === "app" ? [APP_SENDER] : []),
  ].map(keyOf),
});

export const MAIL_FACTS: TriggerFacts = { where: [keyOf("@email")], from: [] };
