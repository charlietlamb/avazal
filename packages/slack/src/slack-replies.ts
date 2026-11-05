import type { ChangePage } from "@avazal/chat/chat-provider-types";
import type { ChatProviderError } from "@avazal/chat/errors";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { Effect, Option, Ref, Stream } from "effect";
import { cursorPages } from "./cursor-pages";
import { nextCursor } from "./cursor-stream";
import { historyChanges } from "./mapping/from-history";
import type { MessagePage } from "./schemas/responses";
import type { Params } from "./wire";

export interface RepliesRequest {
  readonly conversationId: ExternalId;
  readonly limit: number;
  readonly rootId: ExternalId;
}

type ReadPage = (
  params: Params
) => Effect.Effect<MessagePage, ChatProviderError>;

export const threadReplies = (
  readPage: ReadPage,
  { conversationId, limit, rootId }: RepliesRequest
): Effect.Effect<ChangePage, ChatProviderError> =>
  Effect.gen(function* () {
    const pages = yield* Ref.make<readonly MessagePage[]>([]);
    yield* cursorPages((cursor) =>
      readPage({ channel: conversationId, ts: rootId, limit, cursor })
    ).pipe(
      Stream.runForEach((page) => Ref.update(pages, (read) => [...read, page])),
      Effect.catchTag("RateLimited", (error) =>
        Effect.flatMap(Ref.get(pages), (read) =>
          read.length === 0
            ? Effect.fail(error)
            : Effect.logInfo("slack thread replies cut short").pipe(
                Effect.annotateLogs({ pages: read.length })
              )
        )
      )
    );
    const read = yield* Ref.get(pages);
    return {
      changes: historyChanges(
        conversationId,
        read.flatMap((page) => page.messages)
      ),
      next: Option.flatMap(Option.fromNullable(read.at(-1)), nextCursor),
    };
  }).pipe(
    Effect.withSpan("SlackSession.replies", {
      attributes: { conversationId, rootId },
    })
  );
