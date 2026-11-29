import { isCommentRootSubtype } from "@avazal/chat/domain/messages/comment-root";
import { Effect, Option, Stream } from "effect";
import type { SlackMessage } from "../../schemas/messages/message";
import type { MessagePage } from "../../schemas/responses";
import { cursorPages } from "../../transport/cursor-pages";

interface TaskCommentPage {
  readonly replies: readonly (typeof SlackMessage.Type)[];
  readonly root?: typeof SlackMessage.Type | undefined;
}

const isRoot = (message: typeof SlackMessage.Type, root: string) =>
  isCommentRootSubtype(message.subtype) || message.ts === root;

export const readTaskCommentPage = <E, R>(
  read: (cursor: string | undefined) => Effect.Effect<MessagePage, E, R>,
  root: string,
  count: number,
  before?: string
) =>
  cursorPages(read).pipe(
    Stream.runFold({ replies: [] } as TaskCommentPage, (page, next) => ({
      root: page.root ?? next.messages.find((message) => isRoot(message, root)),
      replies: [
        ...new Map(
          [...page.replies, ...next.messages]
            .filter(
              (message) =>
                !isRoot(message, root) &&
                (before === undefined || Number(message.ts) < Number(before))
            )
            .map((message) => [message.ts, message] as const)
        ).values(),
      ]
        .sort((a, b) => Number(a.ts) - Number(b.ts))
        .slice(-(count + 1)),
    })),
    Effect.map(({ root: message, replies }) => {
      const visible = replies.slice(-count);
      return {
        messages: message === undefined ? visible : [message, ...visible],
        next: Option.fromNullable(
          replies.length > count ? visible[0]?.ts : undefined
        ),
      };
    })
  );
