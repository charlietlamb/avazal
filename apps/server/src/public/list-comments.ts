import type { Member } from "@avazal/schema/chat/chat";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { PageRequest } from "@avazal/schema/public/page";
import type { TaskComments } from "@avazal/schema/tasks/comments";
import { Array as Arr, Effect, Order } from "effect";
import { withMarkdown } from "./message-context";
import { paginateCursor } from "./page";

const oldestFirst = Order.mapInput(
  Order.Date,
  (message: { readonly sentAt: Date }) => message.sentAt
);

export const commentMessages = (
  listMembers: readonly Member[],
  comments: TaskComments
) =>
  Arr.sort(comments.messages, oldestFirst).map(
    withMarkdown([...listMembers, ...comments.members])
  );

export const commentPage = (
  operation: string,
  request: PageRequest & {
    readonly conversationId: ConversationId;
    readonly fileId: ExternalId;
    readonly itemId: ExternalId;
  }
) =>
  paginateCursor(operation, request, (api, cursor) =>
    api.chatSurfaces
      .taskComments({
        path: {
          conversationId: request.conversationId,
          fileId: request.fileId,
          itemId: request.itemId,
        },
        urlParams: { cursor },
      })
      .pipe(
        Effect.map((comments) => ({
          members: comments.members,
          items: commentMessages([], comments),
          nextCursor: comments.hasMore ? (comments.nextCursor ?? null) : null,
        }))
      )
  );
