import { Rejected } from "@avazal/chat/domain/errors";
import { WriteContext } from "@avazal/chat-sync/services/writes/write-context";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import {
  DISPOSABLE_SLACK_LIST,
  SlackColumnChecksRefused,
} from "@avazal/schema/api/chat/slack-column-checks";
import { toExternalId } from "@avazal/schema/chat/ids";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { answered } from "./chat-errors";

const UNAVAILABLE = new Rejected({
  reason: "This workspace can't run Slack column checks",
});

export const ChatSlackColumnChecksApiLive = HttpApiBuilder.group(
  AvazalApi,
  "chatSlackColumnChecks",
  (handlers) =>
    Effect.gen(function* () {
      const context = yield* WriteContext;
      return handlers.handle("run", ({ path, payload }) =>
        payload.listId === DISPOSABLE_SLACK_LIST
          ? Effect.flatMap(CurrentMember, (member) =>
              context.inWorkspace(member, path.workspaceId)
            ).pipe(
              Effect.flatMap((writer) =>
                writer.run((session) =>
                  session.slackColumnChecks === undefined
                    ? Effect.fail(UNAVAILABLE)
                    : session.slackColumnChecks(toExternalId(payload.listId))
                )
              ),
              answered("ChatSlackColumnChecksApi.run"),
              Effect.annotateLogs({
                workspaceId: path.workspaceId,
                listId: payload.listId,
              })
            )
          : Effect.fail(
              new SlackColumnChecksRefused({ listId: payload.listId })
            )
      );
    })
);
