import { SlackNotDone } from "@avazal/schema/desktop/slack/slack-failure";
import {
  CanvasCommentRoots,
  canvasCommentThreads,
} from "@avazal/slack/canvas/canvas-comments";
import { commentChannel } from "@avazal/slack/mapping/tasks/task-comments";
import { Effect } from "effect";
import { callSlack } from "./call-slack";
import type { SlackHandlers } from "./slack-handler";

const ROOTS_PAGE = "200";

export const canvasHandlers: SlackHandlers<"ReadCanvasComments"> = {
  ReadCanvasComments: {
    resync: false,
    run: (teamId, request) =>
      Effect.fromNullable(commentChannel(request.fileId)).pipe(
        Effect.orElseFail(
          () => new SlackNotDone({ reason: "This file isn't a canvas" })
        ),
        Effect.flatMap((channel) =>
          callSlack(
            teamId,
            "conversations.history",
            { channel, limit: ROOTS_PAGE },
            CanvasCommentRoots
          )
        ),
        Effect.map(canvasCommentThreads)
      ),
  },
};
