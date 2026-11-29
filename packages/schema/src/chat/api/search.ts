import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../../authentication";
import { Conversation, Member } from "../chat";
import { ChatWorkspaceId, ConversationId, ExternalId } from "../ids";
import { ChatFile, ChatMessage } from "../messages/message";

export const SearchType = Schema.Literal(
  "all",
  "messages",
  "dms",
  "files",
  "people",
  "channels",
  "canvases"
);
export type SearchType = typeof SearchType.Type;

export const SearchHas = Schema.Literal("link", "file", "reaction", "pin");
export type SearchHas = typeof SearchHas.Type;

export const SearchSort = Schema.Literal("relevant", "newest");
export type SearchSort = typeof SearchSort.Type;

const DateParam = Schema.Date;

export const SEARCH_PAGE = 20;
export const MAX_SEARCH_LIMIT = 200;

const SearchLimit = Schema.NumberFromString.pipe(
  Schema.int(),
  Schema.between(1, MAX_SEARCH_LIMIT)
);

export const SearchParams = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  q: Schema.String,
  type: Schema.optionalWith(SearchType, { default: () => "all" }),
  in: Schema.optional(ConversationId),
  from: Schema.optional(ExternalId),
  after: Schema.optional(DateParam),
  before: Schema.optional(DateParam),
  has: Schema.optional(SearchHas),
  threads: Schema.optionalWith(Schema.BooleanFromString, {
    default: () => false,
  }),
  sort: Schema.optionalWith(SearchSort, { default: () => "relevant" }),
  limit: Schema.optionalWith(SearchLimit, { default: () => SEARCH_PAGE }),
});
export type SearchParams = typeof SearchParams.Type;

export const SearchCounts = Schema.Struct({
  messages: Schema.NonNegativeInt,
  dms: Schema.NonNegativeInt,
  files: Schema.NonNegativeInt,
  people: Schema.NonNegativeInt,
  channels: Schema.NonNegativeInt,
  canvases: Schema.NonNegativeInt,
});
export type SearchCounts = typeof SearchCounts.Type;

export const SearchSource = Schema.Literal("local", "provider");
export type SearchSource = typeof SearchSource.Type;

export const MessageHit = Schema.Struct({
  message: ChatMessage,
  source: SearchSource,
});
export type MessageHit = typeof MessageHit.Type;

export const FileHit = Schema.Struct({
  file: ChatFile,
  conversationId: Schema.NullOr(ConversationId),
  sharedBy: Schema.NullOr(ExternalId),
  sharedAt: Schema.NullOr(Schema.Date),
});
export type FileHit = typeof FileHit.Type;

export const ProviderSearchState = Schema.Literal(
  "unused",
  "searched",
  "unavailable",
  "busy"
);
export type ProviderSearchState = typeof ProviderSearchState.Type;

export const SearchPage = Schema.Struct({
  counts: SearchCounts,
  messages: Schema.Array(MessageHit),
  more: Schema.Boolean,
  files: Schema.Array(FileHit),
  people: Schema.Array(Member),
  channels: Schema.Array(Conversation),
  conversations: Schema.Array(Conversation),
  members: Schema.Array(Member),
  provider: ProviderSearchState,
});
export type SearchPage = typeof SearchPage.Type;

export class ChatSearchApi extends HttpApiGroup.make("chatSearch")
  .add(
    HttpApiEndpoint.get("search", "/v1/chat/search")
      .setUrlParams(SearchParams)
      .addSuccess(SearchPage)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
