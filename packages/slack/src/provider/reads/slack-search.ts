import type { ChatProviderError } from "@avazal/chat/domain/errors";
import type { ChatSession } from "@avazal/chat/ports/chat-provider";
import { Effect } from "effect";
import {
  recentQuery,
  searchMatch,
  slackSearchQuery,
} from "../../mapping/search";
import { olderThan, searchGlimpse } from "../../mapping/search-glimpse";
import { SearchMessages } from "../../schemas/responses";
import type { SessionCall } from "../../transport/wire";

export const makeSearch = (
  read: SessionCall<ChatProviderError>
): Pick<ChatSession, "recentMessages" | "searchMessages"> => ({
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
