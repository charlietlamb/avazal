import { SlackNotDone } from "@avazal/schema/desktop/slack/slack-failure";
import type { WriteListView } from "@avazal/schema/desktop/slack/slack-list-requests";
import {
  LIST_RECORD_ARCHIVE,
  listRecordArchiveParams,
} from "@avazal/slack/mapping/lists/list-record-archive";
import { slackViewParams } from "@avazal/slack/mapping/lists/list-view-writes";
import {
  commentChannel,
  commentThread,
} from "@avazal/slack/mapping/tasks/task-comments";
import { readTaskCommentPage } from "@avazal/slack/provider/reads/task-comment-page";
import { MessagePage } from "@avazal/slack/schemas/responses";
import { Effect, Option, Schema } from "effect";
import { callSlack } from "./call-slack";
import { Acknowledged, confirmed } from "./confirm";
import type { SlackHandlers } from "./slack-handler";

const COMMENTS_PAGE = 200;
const Created = Schema.Struct({ id: Schema.String });
const Updated = Schema.Struct({ ok: Schema.Literal(true) });

const ArchivedItems = Schema.Struct({
  items: Schema.Array(Schema.Struct({ id: Schema.String })),
});
const ARCHIVED_PAGE = "5000";

const viewParams = (request: WriteListView) => ({
  list_id: request.fileId,
  ...slackViewParams(request.columns, request),
});

const isArchivedInSlack = (teamId: string, fileId: string, itemId: string) =>
  callSlack(
    teamId,
    "slackLists.items.list",
    { list_id: fileId, archived: "true", limit: ARCHIVED_PAGE },
    ArchivedItems
  ).pipe(Effect.map(({ items }) => items.some(({ id }) => id === itemId)));

export const listHandlers: SlackHandlers<
  "WriteListView" | "SetListItemArchived" | "ReadListComments"
> = {
  SetListItemArchived: {
    resync: false,
    run: (teamId, { archived, fileId, itemId }) =>
      callSlack(
        teamId,
        LIST_RECORD_ARCHIVE,
        listRecordArchiveParams(fileId, itemId, archived),
        Acknowledged
      ).pipe(
        Effect.zipRight(isArchivedInSlack(teamId, fileId, itemId)),
        Effect.flatMap((now) => confirmed(now === archived))
      ),
  },
  /* Slack's own client keeps views with lists.views.*; the public API has no view writes. */
  WriteListView: {
    resync: false,
    run: (teamId, request) =>
      request.target._tag === "Create"
        ? callSlack(
            teamId,
            "lists.views.create",
            {
              ...viewParams(request),
              type: "table",
              name: request.target.name,
            },
            Created
          ).pipe(Effect.map((created) => created.id))
        : callSlack(
            teamId,
            "lists.views.update",
            { ...viewParams(request), id: request.target.viewId },
            Updated
          ).pipe(Effect.as(request.target.viewId)),
  },
  /* A list record or canvas section thread, in the comment channel named after the file. */
  ReadListComments: {
    resync: false,
    run: (teamId, request) => {
      const channel = commentChannel(request.fileId) ?? "";
      const ts = commentThread(request.fileId, request.itemId);
      return readTaskCommentPage(
        (cursor) =>
          callSlack(
            teamId,
            "conversations.replies",
            {
              channel,
              ts,
              limit: String(COMMENTS_PAGE),
              ...(cursor === undefined ? {} : { cursor }),
              ...(request.cursor === undefined
                ? {}
                : { latest: request.cursor }),
            },
            MessagePage
          ),
        ts,
        COMMENTS_PAGE - 1,
        request.cursor
      ).pipe(
        Effect.catchTag("Transient", ({ reason }) =>
          Effect.fail(new SlackNotDone({ reason }))
        ),
        Effect.map((page) => ({
          messages: page.messages,
          cursor: request.cursor,
          nextCursor: Option.getOrNull(page.next),
          hasMore: Option.isSome(page.next),
        }))
      );
    },
  },
};
