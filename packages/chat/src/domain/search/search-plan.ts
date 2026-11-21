import type {
  SearchHas,
  SearchParams,
  SearchSort,
} from "@avazal/schema/chat/api/search";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";

const WHITESPACE = /\s+/g;

export type SearchScope = "all" | "direct";

export interface SearchPlan {
  readonly after: Date | null;
  readonly before: Date | null;
  readonly conversationId: ConversationId | null;
  readonly fromMemberId: ExternalId | null;
  readonly has: SearchHas | null;
  readonly limit: number;
  readonly scope: SearchScope;
  readonly sort: SearchSort;
  readonly text: string;
  readonly threadsOnly: boolean;
}

const normalizeQuery = (raw: string) => raw.replace(WHITESPACE, " ").trim();

export const searchPlan = (params: SearchParams): SearchPlan => ({
  text: normalizeQuery(params.q),
  scope: params.type === "dms" ? "direct" : "all",
  conversationId: params.in ?? null,
  fromMemberId: params.from ?? null,
  after: params.after ?? null,
  before: params.before ?? null,
  has: params.has ?? null,
  threadsOnly: params.threads,
  sort: params.sort,
  limit: params.limit,
});

export const isEmptyPlan = (plan: SearchPlan) =>
  plan.text === "" &&
  plan.conversationId === null &&
  plan.fromMemberId === null &&
  plan.has === null;

export const onlyMessages = (plan: SearchPlan) =>
  plan.conversationId !== null ||
  plan.fromMemberId !== null ||
  plan.after !== null ||
  plan.before !== null ||
  plan.has !== null ||
  plan.threadsOnly;

const PROVIDER_TYPES: ReadonlySet<SearchParams["type"]> = new Set([
  "all",
  "messages",
  "dms",
]);

export const wantsProvider = (
  type: SearchParams["type"],
  plan: SearchPlan,
  localHits: number
) =>
  PROVIDER_TYPES.has(type) &&
  !isEmptyPlan(plan) &&
  !plan.threadsOnly &&
  localHits < plan.limit;
