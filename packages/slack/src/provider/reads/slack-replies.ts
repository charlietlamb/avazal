import type { ChatProviderError } from "@avazal/chat/domain/errors";
import type { ChangePage } from "@avazal/chat/ports/chat-provider-types";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ProviderNotVisible } from "@avazal/schema/providers/errors";
import { Effect, Option, Ref, Stream } from "effect";
import { historyChanges } from "../../mapping/history/from-history";
import type { MessagePage } from "../../schemas/responses";
import { cursorPages } from "../../transport/cursor-pages";
import { nextCursor } from "../../transport/cursor-stream";
import type { Params } from "../../transport/wire";

export interface RepliesRequest {
  readonly conversationId: ExternalId;
  readonly limit: number;
  readonly rootId: ExternalId;
}

type ReadError = ChatProviderError | ProviderNotVisible;

export const threadReplies = (
  readPage: (params: Params) => Effect.Effect<MessagePage, ReadError>,
  { conversationId, limit, rootId }: RepliesRequest
): Effect.Effect<ChangePage, ReadError> =>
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
