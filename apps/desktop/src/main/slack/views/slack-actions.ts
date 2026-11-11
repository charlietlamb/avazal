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
import { writeDraft } from "./slack-drafts";
import { mutedIn, NotificationPrefs } from "./slack-notification-prefs";
import { savedState, WireSaved } from "./slack-saved";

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

const SavedItem = Schema.Struct({ item: WireSaved });

const DONE: SlackActionOutcome = { _tag: "Done" };
const notDone = (reason: string): SlackActionOutcome => ({
  _tag: "NotDone",
  reason,
});
const UNCONFIRMED: SlackActionOutcome = {
  _tag: "Unknown",
  reason: "Slack didn't confirm the change",
};
const confirmed = (matches: boolean) => (matches ? DONE : UNCONFIRMED);

type SetMuted = Extract<SlackActionRequest, { _tag: "SetMuted" }>;
type SetFollowing = Extract<SlackActionRequest, { _tag: "SetFollowing" }>;
type SetSaved = Extract<SlackActionRequest, { _tag: "SetSaved" }>;

/* Slack keeps archived on top of completed, so leaving archived takes an unarchive first. */
const MARKS = {
  in_progress: ["unarchived", "uncompleted"],
  completed: ["unarchived", "completed"],
  archived: ["archived"],
} as const;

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

    const setSaved = (teamId: string, request: SetSaved) => {
      const key = {
        item_type: "message",
        item_id: request.conversationId,
        ts: request.messageId,
      };
      const update = (params: Record<string, string>) =>
        Effect.map(
          web.call(teamId, "saved.update", { ...key, ...params }, SavedItem),
          ({ item }) => item
        );
      return Match.valueTags(request.change, {
        Add: () =>
          Effect.as(web.call(teamId, "saved.add", key, SavedItem), DONE),
        Remove: () =>
          Effect.as(web.call(teamId, "saved.delete", key, Acknowledged), DONE),
        Move: ({ state }) =>
          Effect.reduce(MARKS[state], state, (_, mark) =>
            Effect.map(update({ mark }), savedState)
          ).pipe(Effect.map((after) => confirmed(after === state))),
        Remind: ({ at }) => {
          const due = at === null ? 0 : Math.floor(at.getTime() / 1000);
          return Effect.map(update({ date_due: String(due) }), (item) =>
            confirmed(item.date_due === due)
          );
        },
      });
    };

    const run = (request: SlackActionRequest) =>
      sessionTeam(web, api, request.workspaceId).pipe(
        Effect.matchEffect({
          onFailure: (reason) => Effect.succeed(notDone(reason)),
          onSuccess: (teamId) =>
            Match.valueTags(request, {
              SetMuted: (muted) => setMuted(teamId, muted),
              SetFollowing: (following) => setFollowing(teamId, following),
              SetSaved: (saved) => setSaved(teamId, saved),
              SetDraft: (draft) =>
                writeDraft(teamId, draft).pipe(
                  Effect.as(DONE),
                  Effect.provideService(SlackWeb, web)
                ),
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
          /* Draft writes land in Avazal from the composer; resyncing on every keystroke burst is waste. */
          outcome._tag === "Done" && request._tag !== "SetDraft"
            ? snapshots.syncNow
            : Effect.void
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
