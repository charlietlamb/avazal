import type { SearchMatch } from "@avazal/chat/ports/chat-provider-types";
import type {
  ProviderSearchState,
  RemoteMessageHit,
  SearchPage,
  SearchParams,
} from "@avazal/schema/chat/api/search";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { parseSlackLink } from "@avazal/schema/chat/slack/link";
import { Effect } from "effect";
import type { Writer } from "../writes/write-context";
import { providerMessageMembers } from "./provider-message-members";

const emptyPage = (provider: ProviderSearchState): SearchPage => ({
  counts: {
    messages: 0,
    dms: 0,
    files: 0,
    people: 0,
    channels: 0,
    canvases: 0,
  },
  messages: [],
  remoteMessages: [],
  more: false,
  refine: false,
  files: [],
  people: [],
  channels: [],
  conversations: [],
  members: [],
  provider,
});

const permalink = (match: SearchMatch) => {
  const parsed = match.url === undefined ? null : parseSlackLink(match.url);
  return parsed?.channel === match.conversationId &&
    parsed.message === match.messageId
    ? (match.url ?? "")
    : `https://app.slack.com/archives/${match.conversationId}/p${match.messageId.replace(".", "")}${match.threadRootId === null ? "" : `?thread_ts=${match.threadRootId}`}`;
};

const remoteHit = (match: SearchMatch): RemoteMessageHit => ({
  ...match,
  channelName: match.channelName ?? null,
  url: permalink(match),
});

export const providerMessageSearch = (
  writer: Writer,
  params: SearchParams,
  conversationId: ExternalId | null
): Effect.Effect<SearchPage> =>
  Effect.gen(function* () {
    const text = params.q.replace(/\s+/g, " ").trim();
    if (text.length < 2 || params.type !== "messages" || params.threads) {
      return emptyPage("unused");
    }
    const count = Math.min(params.limit, 100);
    const page = params.page ?? 1;
    return yield* writer
      .run((chat) =>
        chat
          .searchMessages({
            text,
            conversationId,
            count,
            page,
            sort: params.sort,
            fromMemberId: params.from ?? null,
            after: params.after ?? null,
            before: params.before ?? null,
            has: params.has ?? null,
          })
          .pipe(
            Effect.flatMap((found) =>
              Effect.gen(function* () {
                const matches = found.matches.slice(0, count);
                const members = yield* providerMessageMembers(
                  chat,
                  params.workspaceId,
                  matches.map((match) => match.authorId)
                );
                return {
                  ...emptyPage("searched"),
                  counts: {
                    ...emptyPage("searched").counts,
                    messages: found.total,
                  },
                  remoteMessages: matches.map(remoteHit),
                  members,
                  more: page < 100 && page * count < found.total,
                  refine: page >= 100 && page * count < found.total,
                } satisfies SearchPage;
              })
            ),
            Effect.catchTags({
              RateLimited: () => Effect.succeed(emptyPage("busy")),
              Transient: () => Effect.succeed(emptyPage("unavailable")),
              ProviderUnavailable: () =>
                Effect.succeed(emptyPage("unavailable")),
            })
          )
      )
      .pipe(
        Effect.catchTag("Rejected", () =>
          Effect.succeed(emptyPage("unavailable"))
        )
      );
  }).pipe(Effect.withSpan("ChatSearch.providerMessages"));
