import type { WriteListView } from "@avazal/schema/desktop/slack/slack-list-requests";
import { slackViewParams } from "@avazal/slack/mapping/lists/list-view-writes";
import { Effect, Option, Schema } from "effect";
import { SlackWeb } from "../transport/web-api";
import { callSlack } from "./call-slack";
import type { SlackHandlers } from "./slack-handler";

const COMMENTS_PAGE = 200;
const Created = Schema.Struct({ id: Schema.String });
const Updated = Schema.Struct({ ok: Schema.Literal(true) });

const viewParams = (request: WriteListView) => ({
  list_id: request.fileId,
  ...slackViewParams(request.columns, request),
});

export const listHandlers: SlackHandlers<"WriteListView" | "ReadListComments"> =
  {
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
    /* A list's comments live in a channel named after the file, one thread per record keyed `<fileId>-<recordId>`. */
    ReadListComments: {
      resync: false,
      run: (teamId, request) =>
        Effect.flatMap(SlackWeb, (web) =>
          web.replies(teamId, {
            channel: `C${request.fileId.slice(1)}`,
            rootId: `${request.fileId}-${request.itemId}`,
            limit: COMMENTS_PAGE,
            cursor: request.cursor,
          })
        ).pipe(
          Effect.map((page) => ({
            messages: page.messages,
            cursor: request.cursor,
            nextCursor: Option.getOrNull(page.next),
            hasMore: Option.isSome(page.next),
          }))
        ),
    },
  };
