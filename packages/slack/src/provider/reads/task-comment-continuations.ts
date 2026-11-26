import { createHash, randomUUID } from "node:crypto";
import { type ChatProviderError, Rejected } from "@avazal/chat/domain/errors";
import { isCommentRootSubtype } from "@avazal/chat/domain/messages/comment-root";
import type { TaskCommentContinuation } from "@avazal/schema/tasks/comments";
import {
  Cache,
  Clock,
  Duration,
  Effect,
  Equal,
  Exit,
  Hash,
  Option,
} from "effect";
import { isTs } from "../../mapping/ts";
import type { SlackMessage } from "../../schemas/messages/message";
import type { MessagePage } from "../../schemas/responses";
import { nextCursor } from "../../transport/cursor-stream";
import { budgetOf } from "../../transport/tiers";

interface Page {
  readonly continuation?: TaskCommentContinuation;
  readonly messages: MessagePage["messages"];
  readonly next: Option.Option<string>;
}

interface Resume {
  readonly before: string | undefined;
  readonly cursor: string;
  readonly page: Page;
  readonly root: typeof SlackMessage.Type | undefined;
  readonly scope: string;
}

class PageRead implements Equal.Equal {
  readonly id: string;
  readonly fetch: Effect.Effect<Page, ChatProviderError>;
  constructor(id: string, fetch: Effect.Effect<Page, ChatProviderError>) {
    this.id = id;
    this.fetch = fetch;
  }
  [Equal.symbol](other: Equal.Equal): boolean {
    return other instanceof PageRead && this.id === other.id;
  }
  [Hash.symbol](): number {
    return Hash.string(this.id);
  }
}

const expired = new Rejected({
  reason: "Comments changed. Refresh to continue",
});
const interval = budgetOf("conversations.replies", false).interval;

export const commentReadScope = (token: string, team: string, user: string) =>
  createHash("sha256")
    .update(JSON.stringify([token, team, user]))
    .digest("hex");

export const makeTaskCommentContinuations = Effect.gen(function* () {
  const cursors = yield* Cache.make({
    capacity: 1000,
    timeToLive: Duration.minutes(15),
    lookup: (_key: string): Effect.Effect<Resume, Rejected> =>
      Effect.fail(expired),
  });
  const pages = yield* Cache.makeWith({
    capacity: 1000,
    timeToLive: (exit: Exit.Exit<Exit.Exit<Page, ChatProviderError>>) =>
      Exit.isSuccess(exit) && Exit.isSuccess(exit.value)
        ? interval
        : Duration.zero,
    lookup: (request: PageRead) => Effect.exit(request.fetch),
  });

  return (
    scope: string,
    root: string,
    read: (
      cursor?: string,
      before?: string
    ) => Effect.Effect<MessagePage, ChatProviderError>,
    cursor?: string
  ) =>
    Effect.gen(function* () {
      if (
        cursor !== undefined &&
        !cursor.startsWith("comments:") &&
        !isTs(cursor)
      ) {
        return yield* expired;
      }
      const saved = cursor?.startsWith("comments:")
        ? yield* cursors.getOption(cursor)
        : Option.none<Resume>();
      if (
        cursor?.startsWith("comments:") &&
        (Option.isNone(saved) || saved.value.scope !== scope)
      ) {
        return yield* expired;
      }
      const resume = Option.getOrUndefined(saved);
      const before = resume === undefined ? cursor : resume.before;
      const now = yield* Clock.currentTimeMillis;
      if (
        resume?.page.continuation !== undefined &&
        now < resume.page.continuation.availableAt.getTime()
      ) {
        return resume.page;
      }
      const fetch = Effect.gen(function* () {
        const result = yield* read(resume?.cursor, before);
        const message =
          resume?.root ??
          result.messages.find(
            (candidate) =>
              isCommentRootSubtype(candidate.subtype) || candidate.ts === root
          );
        const messages =
          message === undefined ||
          result.messages.some((candidate) => candidate.ts === message.ts)
            ? result.messages
            : [message, ...result.messages];
        const next = nextCursor(result);
        if (Option.isNone(next)) {
          return { messages, next };
        }
        const id = `comments:${yield* Effect.sync(randomUUID)}`;
        const at = yield* Clock.currentTimeMillis;
        const page: Page = {
          messages,
          next: Option.some(id),
          continuation: {
            direction: "newer",
            availableAt: new Date(at + Duration.toMillis(interval)),
          },
        };
        yield* cursors.set(id, {
          scope,
          cursor: next.value,
          before,
          root: message,
          page,
        });
        return page;
      }).pipe(
        Effect.tapError((error) => {
          if (resume === undefined || cursor === undefined) {
            return Effect.void;
          }
          if (error._tag === "RateLimited") {
            return Effect.flatMap(Clock.currentTimeMillis, (at) =>
              cursors.set(cursor, {
                ...resume,
                page: {
                  ...resume.page,
                  continuation: {
                    direction: "newer",
                    availableAt: new Date(
                      at + Duration.toMillis(error.retryAfter)
                    ),
                  },
                },
              })
            );
          }
          return error._tag === "Transient" &&
            error.reason.endsWith(" invalid_cursor")
            ? cursors.invalidate(cursor)
            : Effect.void;
        })
      );
      const id = JSON.stringify([scope, cursor]);
      const request = new PageRead(id, fetch);
      return yield* pages.get(request).pipe(
        Effect.tap((result) =>
          Exit.isFailure(result)
            ? pages.invalidateWhen(request, (current) => current === result)
            : Effect.void
        ),
        Effect.flatten
      );
    }).pipe(Effect.withSpan("SlackSession.taskCommentContinuation"));
});
