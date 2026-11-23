import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../../principal";
import { Conversation, Member } from "../chat";
import { ChatWorkspaceId, ConversationId, ExternalId } from "../ids";
import { ChatFile, ChatMessage } from "../messages/message";
import { RichText } from "../messages/rich-text";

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
  provider: Schema.optional(Schema.Literal("fallback", "always")),
  page: Schema.optional(
    Schema.NumberFromString.pipe(Schema.int(), Schema.between(1, 100))
  ),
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

export const RemoteMessageHit = Schema.Struct({
  conversationId: ExternalId,
  channelName: Schema.NullOr(Schema.String),
  messageId: ExternalId,
  authorId: Schema.NullOr(ExternalId),
  sentAt: Schema.Date,
  content: RichText,
  threadRootId: Schema.NullOr(ExternalId),
  url: Schema.String,
});
export type RemoteMessageHit = typeof RemoteMessageHit.Type;

export const SearchPage = Schema.Struct({
  remoteMessages: Schema.optional(Schema.Array(RemoteMessageHit)),
  refine: Schema.optional(Schema.Boolean),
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

export const RemoteMessageParams = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  conversationId: ExternalId.pipe(Schema.pattern(/^[CDG][A-Z0-9]+$/)),
  messageId: ExternalId.pipe(Schema.pattern(/^\d+\.\d{6}$/)),
  threadRootId: Schema.optional(
    ExternalId.pipe(Schema.pattern(/^\d+\.\d{6}$/))
  ),
});
export type RemoteMessageParams = typeof RemoteMessageParams.Type;

export const RemoteMessagePage = Schema.Struct({
  members: Schema.optional(Schema.Array(Member)),
  message: Schema.NullOr(RemoteMessageHit),
  provider: ProviderSearchState,
});
export type RemoteMessagePage = typeof RemoteMessagePage.Type;

export class ChatSearchApi extends HttpApiGroup.make("chatSearch")
  .add(
    HttpApiEndpoint.get("search", "/v1/chat/search")
      .setUrlParams(SearchParams)
      .addSuccess(SearchPage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("remoteMessage", "/v1/chat/search/message")
      .setUrlParams(RemoteMessageParams)
      .addSuccess(RemoteMessagePage)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
