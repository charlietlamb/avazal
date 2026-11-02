import type { ChatSession } from "@avazal/chat/chat-provider";
import { Rejected } from "@avazal/chat/errors";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { Effect, Option } from "effect";
import {
  commentChannel,
  commentThread,
  taskThreadOf,
} from "./mapping/task-comments";

const NO_COMMENTS = new Rejected({
  reason: "Comments for this item aren't available here",
});

type TaskCommentMethods = Required<
  Pick<ChatSession, "taskComments" | "commentOnTask">
>;

export const makeTaskComments = ({
  replies,
  send,
}: Pick<ChatSession, "replies" | "send">): TaskCommentMethods => {
  const taskComments = (fileId: ExternalId, itemId: ExternalId) =>
    Effect.gen(function* () {
      const channel = commentChannel(fileId);
      if (channel === null) {
        return yield* NO_COMMENTS;
      }
      const page = yield* replies(channel, commentThread(fileId, itemId));
      const thread = taskThreadOf(
        channel,
        page.changes,
        Option.isSome(page.next)
      );
      return thread ?? (yield* NO_COMMENTS);
    });

  return {
    taskComments,
    commentOnTask: (thread, content) =>
      send(thread.conversationId, {
        broadcast: false,
        content,
        fileIds: [],
        threadRootId: thread.rootId,
      }),
  };
};
