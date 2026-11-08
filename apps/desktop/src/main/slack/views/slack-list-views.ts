import type {
  SlackListViewOutcome,
  SlackListViewWrite,
} from "@avazal/schema/desktop/slack-list-views";
import { slackViewParams } from "@avazal/slack/mapping/lists/list-view-writes";
import { Context, Effect, Layer, Schema } from "effect";
import { ImportApi } from "../import/import-api";
import { sessionTeam } from "../session/session-team";
import type { SlackWebError } from "../transport/slack-errors";
import { SlackWeb } from "../transport/web-api";

const Created = Schema.Struct({ id: Schema.String });
const Updated = Schema.Struct({ ok: Schema.Literal(true) });

const notSaved = (reason: string): SlackListViewOutcome => ({
  _tag: "NotSaved",
  reason,
});

const reasonOf = (error: SlackWebError) => {
  switch (error._tag) {
    case "SlackSignedOut":
      return "no Slack session";
    case "SlackRateLimited":
      return "Slack is rate limiting";
    default:
      return error.error;
  }
};

/* Slack's own client keeps views with lists.views.*; the public API has no view writes. */
const viewCall = (write: SlackListViewWrite) => {
  const params = {
    list_id: write.fileId,
    ...slackViewParams(write.columns, write),
  };
  return write.target._tag === "Create"
    ? {
        method: "lists.views.create",
        params: { ...params, type: "table", name: write.target.name },
      }
    : {
        method: "lists.views.update",
        params: { ...params, id: write.target.viewId },
      };
};

export class SlackListViews extends Context.Tag(
  "@avazal/desktop/SlackListViews"
)<
  SlackListViews,
  {
    readonly write: (
      request: SlackListViewWrite
    ) => Effect.Effect<SlackListViewOutcome>;
  }
>() {}

export const SlackListViewsLive = Layer.effect(
  SlackListViews,
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const api = yield* ImportApi;
    const save = (teamId: string, request: SlackListViewWrite) => {
      const { method, params } = viewCall(request);
      const target = request.target;
      return (
        target._tag === "Create"
          ? web
              .call(teamId, method, params, Created)
              .pipe(Effect.map((created) => created.id))
          : web
              .call(teamId, method, params, Updated)
              .pipe(Effect.as(target.viewId))
      ).pipe(
        Effect.map(
          (viewId): SlackListViewOutcome => ({ _tag: "Saved", viewId })
        ),
        Effect.catchAll((error) => Effect.succeed(notSaved(reasonOf(error))))
      );
    };
    const write = (request: SlackListViewWrite) =>
      sessionTeam(web, api, request.workspaceId).pipe(
        Effect.matchEffect({
          onFailure: (reason) => Effect.succeed(notSaved(reason)),
          onSuccess: (teamId) => save(teamId, request),
        }),
        Effect.withSpan("SlackListViews.write", {
          attributes: {
            workspaceId: request.workspaceId,
            fileId: request.fileId,
            target: request.target._tag,
          },
        })
      );
    return SlackListViews.of({ write });
  })
);
