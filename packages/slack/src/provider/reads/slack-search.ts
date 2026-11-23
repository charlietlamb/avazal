import type { ChatProviderError } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import { Effect } from "effect";
import {
  recentQuery,
  searchMatch,
  slackSearchQuery,
} from "../../mapping/search";
import { olderThan, searchGlimpse } from "../../mapping/search-glimpse";
import {
  ConversationInfo,
  MessagePage,
  SearchMessages,
} from "../../schemas/responses";
import type { SessionCall } from "../../transport/wire";

export const makeSearch = (
  read: SessionCall<ChatProviderError>
): Pick<
  ChatSession,
  "recentMessages" | "searchMessages" | "lookupMessage"
> => ({
  lookupMessage: (request) =>
    Effect.gen(function* () {
      const info = yield* read(
        "conversations.info",
        { channel: request.conversationId },
        ConversationInfo
      );
      const result = yield* read(
        request.threadRootId === undefined
          ? "conversations.history"
          : "conversations.replies",
        {
          channel: request.conversationId,
          ...(request.threadRootId === undefined
            ? {}
            : { ts: request.threadRootId }),
          oldest: request.messageId,
          latest: request.messageId,
          inclusive: true,
          limit: 1,
        },
        MessagePage
      );
      const message = result.result.messages.find(
        (candidate) => candidate.ts === request.messageId
      );
      return message === undefined
        ? null
        : searchMatch({
            ...message,
            channel: {
              id: request.conversationId,
              name: info.result.channel.name,
            },
            permalink: `https://app.slack.com/archives/${request.conversationId}/p${request.messageId.replace(".", "")}${request.threadRootId === undefined ? "" : `?thread_ts=${request.threadRootId}`}`,
          });
    }),
  recentMessages: (request) =>
    Effect.map(
      read(
        "search.messages",
        {
          query: recentQuery(request),
          sort: "timestamp",
          sort_dir: "desc",
          count: request.count,
          page: request.page,
        },
        SearchMessages
      ),
      ({ result }) => {
        const glimpses = result.messages.matches
          .flatMap((raw) => searchGlimpse(raw) ?? [])
          .filter(olderThan(request.before));
        return {
          changes: glimpses.flatMap((glimpse) => glimpse.changes),
          matches: glimpses.map((glimpse) => glimpse.match),
          pages: result.messages.paging?.pages ?? 1,
        };
      }
    ),
  searchMessages: (query) =>
    Effect.map(
      read(
        "search.messages",
        {
          query: slackSearchQuery(query),
          count: query.count,
          page: query.page ?? 1,
          sort: query.sort === "relevant" ? "score" : "timestamp",
          sort_dir: "desc",
        },
        SearchMessages
      ),
      ({ result }) => ({
        matches: result.messages.matches.flatMap(
          (match) => searchMatch(match) ?? []
        ),
        total: result.messages.total,
      })
    ),
});
