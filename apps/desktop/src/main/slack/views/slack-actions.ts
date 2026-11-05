import type {
  SlackActionOutcome,
  SlackActionRequest,
} from "@avazal/schema/desktop/slack-actions";
import { Context, Effect, Layer, Match, Schema } from "effect";
import { ImportApi } from "../import/import-api";
import { SlackSnapshotSync } from "../import/sync/snapshot-sync";
import { sessionTeam } from "../session/session-team";
import { failureOf } from "../transport/slack-errors";
import { SlackWeb } from "../transport/web-api";
import { mutedIn, NotificationPrefs } from "./slack-notification-prefs";

const NotificationsSet = Schema.Struct({
  all_notifications_prefs: NotificationPrefs,
});
const Acknowledged = Schema.Struct({});
const RootState = Schema.Struct({
  messages: Schema.optionalWith(
    Schema.Array(
      Schema.Struct({ subscribed: Schema.optional(Schema.Boolean) })
    ),
    { default: () => [] }
  ),
});

const DONE: SlackActionOutcome = { _tag: "Done" };
const notDone = (reason: string): SlackActionOutcome => ({
  _tag: "NotDone",
  reason,
});
const UNCONFIRMED: SlackActionOutcome = {
  _tag: "Unknown",
  reason: "Slack didn't confirm the change",
};

type SetMuted = Extract<SlackActionRequest, { _tag: "SetMuted" }>;
type SetFollowing = Extract<SlackActionRequest, { _tag: "SetFollowing" }>;

export class SlackActions extends Context.Tag("@avazal/desktop/SlackActions")<
  SlackActions,
  {
    readonly run: (
      request: SlackActionRequest
    ) => Effect.Effect<SlackActionOutcome>;
  }
>() {}

export const SlackActionsLive = Layer.effect(
  SlackActions,
  Effect.gen(function* () {
    const web = yield* SlackWeb;
    const api = yield* ImportApi;
    const snapshots = yield* SlackSnapshotSync;

    const setMuted = (teamId: string, request: SetMuted) =>
      Effect.map(
        web.call(
          teamId,
          "users.prefs.setNotifications",
          {
            global: "false",
            channel_ids: request.conversationId,
            prefs: JSON.stringify([
              { name: "muted", value: String(request.muted) },
            ]),
            sync: "false",
          },
          NotificationsSet
        ),
        (result) =>
          mutedIn(result.all_notifications_prefs).includes(
            request.conversationId
          ) === request.muted
            ? DONE
            : UNCONFIRMED
      );

    /* Slack accepts a follow on a reply-less message but ignores it, so read the root back. */
    const setFollowing = (teamId: string, request: SetFollowing) =>
      Effect.gen(function* () {
        const params = {
          channel: request.conversationId,
          thread_ts: request.rootId,
        };
        yield* web.call(
          teamId,
          request.following
            ? "subscriptions.thread.add"
            : "subscriptions.thread.remove",
          params,
          Acknowledged
        );
        const { messages } = yield* web.call(
          teamId,
          "conversations.replies",
          { channel: request.conversationId, ts: request.rootId, limit: "1" },
          RootState
        );
        const subscribed = messages[0]?.subscribed;
        if (subscribed === undefined) {
          return notDone("Slack only follows threads that have replies");
        }
        return subscribed === request.following ? DONE : UNCONFIRMED;
      });

    const run = (request: SlackActionRequest) =>
      sessionTeam(web, api, request.workspaceId).pipe(
        Effect.matchEffect({
          onFailure: (reason) => Effect.succeed(notDone(reason)),
          onSuccess: (teamId) =>
            Match.valueTags(request, {
              SetMuted: (muted) => setMuted(teamId, muted),
              SetFollowing: (following) => setFollowing(teamId, following),
            }).pipe(
              Effect.catchAll((error) => {
                const { definite, reason } = failureOf(error);
                return Effect.succeed<SlackActionOutcome>(
                  definite ? notDone(reason) : { _tag: "Unknown", reason }
                );
              })
            ),
        }),
        Effect.tap((outcome) =>
          outcome._tag === "Done" ? snapshots.syncNow : Effect.void
        ),
        Effect.tap((outcome) =>
          Effect.annotateCurrentSpan({ outcome: outcome._tag })
        ),
        Effect.withSpan("SlackActions.run", {
          attributes: {
            action: request._tag,
            workspaceId: request.workspaceId,
            conversationId: request.conversationId,
          },
        })
      );

    return SlackActions.of({ run });
  })
);
