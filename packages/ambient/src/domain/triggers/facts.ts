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

export type ChatAuthorKind = "teammate" | "external" | "guest" | "app";

export interface AuthorRow {
  readonly appExternalId: string | null;
  readonly authorExternalId: string | null;
  readonly homeOrg: string;
  readonly isGuest: boolean | null;
  readonly memberKind: string | null;
  readonly orgExternalId: string | null;
}

export const DIRECT_KINDS: readonly string[] = ["dm", "group", "self"];
export const MACHINE_KINDS: readonly string[] = ["bot", "app", "system"];

export const isDirectKind = (kind: string) => DIRECT_KINDS.includes(kind);

export const authorKindOf = (row: AuthorRow): ChatAuthorKind => {
  if (
    row.appExternalId !== null ||
    row.authorExternalId === null ||
    MACHINE_KINDS.includes(row.memberKind ?? "")
  ) {
    return "app";
  }
  if (row.isGuest === true) {
    return "guest";
  }
  return row.orgExternalId !== null && row.orgExternalId !== row.homeOrg
    ? "external"
    : "teammate";
};

export const authorMemberId = (row: AuthorRow) =>
  authorKindOf(row) === "app" ? null : row.authorExternalId;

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
