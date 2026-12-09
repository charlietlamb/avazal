import type { ChatProviderError } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import { slackConversationUrl } from "@avazal/search/text/slack";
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
        "conversations.replies",
        {
          channel: request.conversationId,
          ts: request.threadRootId ?? request.messageId,
          oldest: request.messageId,
          latest: request.messageId,
          inclusive: true,
          limit: 1,
        },
        MessagePage
      ).pipe(
        Effect.catchTag("Transient", (error) =>
          error.reason === "slack conversations.replies thread_not_found"
            ? Effect.succeed({ result: { messages: [] }, self: info.self })
            : Effect.fail(error)
        )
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
            permalink: slackConversationUrl(
              "app",
              request.conversationId,
              request.messageId,
              message.thread_ts
            ),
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
        const scope = request.changeScope;
        return {
          changes: glimpses.flatMap(({ changes, match }) =>
            scope === undefined || scope.has(match.conversationId)
              ? changes
              : []
          ),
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
