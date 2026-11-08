import type { ChatWriteError } from "@avazal/chat/domain/errors";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { Duration, Effect, Option } from "effect";
import {
  type CommentCounts,
  commentChannel,
  commentCounts,
} from "../../mapping/tasks/task-comments";
import { CommentRoots } from "../../schemas/lists/list-comments";
import { pageLimit } from "../../transport/tiers";
import type { SessionCall } from "../../transport/wire";

const COUNT_PAGE = 200;
const COUNT_WAIT = Duration.seconds(2);

/* Unlisted apps get one history call a minute, so counts are best-effort. */
export const listCommentCounts =
  (call: SessionCall<ChatWriteError>, listed: boolean) =>
  (fileId: ExternalId): Effect.Effect<CommentCounts | null> => {
    const channel = commentChannel(fileId);
    if (channel === null) {
      return Effect.succeed(null);
    }
    return call(
      "conversations.history",
      {
        channel,
        limit: pageLimit("conversations.history", listed, COUNT_PAGE),
      },
      CommentRoots
    ).pipe(
      Effect.map(({ result }) =>
        commentCounts(result.messages, result.has_more !== true)
      ),
      Effect.tapError((error) =>
        Effect.logDebug("slack list comment counts skipped").pipe(
          Effect.annotateLogs({ fileId, error: error._tag })
        )
      ),
      Effect.option,
      Effect.timeoutOption(COUNT_WAIT),
      Effect.map((counts) => Option.getOrNull(Option.flatten(counts))),
      Effect.withSpan("SlackSurfaces.commentCounts")
    );
  };
