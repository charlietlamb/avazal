import type { WriteListView } from "@avazal/schema/desktop/slack/slack-list-requests";
import { slackViewParams } from "@avazal/slack/mapping/lists/list-view-writes";
import { Effect, Schema } from "effect";
import { SlackWeb } from "../transport/web-api";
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
        Effect.flatMap(SlackWeb, (web) => {
          const { target } = request;
          return target._tag === "Create"
            ? web
                .call(
                  teamId,
                  "lists.views.create",
                  { ...viewParams(request), type: "table", name: target.name },
                  Created
                )
                .pipe(Effect.map((created) => created.id))
            : web
                .call(
                  teamId,
                  "lists.views.update",
                  { ...viewParams(request), id: target.viewId },
                  Updated
                )
                .pipe(Effect.as(target.viewId));
        }),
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
          })
        ).pipe(
          Effect.map((page) => ({
            messages: page.messages,
            more: page.hasMore,
          }))
        ),
    },
  };
