import { SlackNotDone } from "@avazal/schema/desktop/slack/slack-failure";
import type { SetSaved } from "@avazal/schema/desktop/slack/slack-personal-requests";
import { Effect, Match, Schema } from "effect";
import { SlackWeb } from "../transport/web-api";
import { writeDraft } from "../views/slack-drafts";
import { mutedIn, NotificationPrefs } from "../views/slack-notification-prefs";
import { savedState, WireSaved } from "../views/slack-saved";
import { Acknowledged, confirmed } from "./confirm";
import type { SlackHandlers } from "./slack-handler";

const NotificationsSet = Schema.Struct({
  all_notifications_prefs: NotificationPrefs,
});
const RootState = Schema.Struct({
  messages: Schema.optionalWith(
    Schema.Array(
      Schema.Struct({ subscribed: Schema.optional(Schema.Boolean) })
    ),
    { default: () => [] }
  ),
});
const SavedItem = Schema.Struct({ item: WireSaved });

/* Slack keeps archived on top of completed, so leaving archived takes an unarchive first. */
const MARKS = {
  in_progress: ["unarchived", "uncompleted"],
  completed: ["unarchived", "completed"],
  archived: ["archived"],
} as const;

const setSaved = (teamId: string, request: SetSaved) =>
  Effect.flatMap(SlackWeb, (web) => {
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
      Add: () => Effect.asVoid(web.call(teamId, "saved.add", key, SavedItem)),
      Remove: () =>
        Effect.asVoid(web.call(teamId, "saved.delete", key, Acknowledged)),
      Move: ({ state }) =>
        Effect.reduce(MARKS[state], state, (_, mark) =>
          Effect.map(update({ mark }), savedState)
        ).pipe(Effect.flatMap((after) => confirmed(after === state))),
      Remind: ({ at }) => {
        const due = at === null ? 0 : Math.floor(at.getTime() / 1000);
        return Effect.flatMap(update({ date_due: String(due) }), (item) =>
          confirmed(item.date_due === due)
        );
      },
    });
  });

export const personalHandlers: SlackHandlers<
  "SetMuted" | "SetFollowing" | "MarkThreadRead" | "SetSaved" | "SetDraft"
> = {
  SetMuted: {
    resync: true,
    run: (teamId, request) =>
      SlackWeb.pipe(
        Effect.flatMap((web) =>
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
          )
        ),
        Effect.flatMap((result) =>
          confirmed(
            mutedIn(result.all_notifications_prefs).includes(
              request.conversationId
            ) === request.muted
          )
        )
      ),
  },
  /* Slack accepts a follow on a reply-less message but ignores it, so read the root back. */
  SetFollowing: {
    resync: true,
    run: (teamId, request) =>
      Effect.gen(function* () {
        const web = yield* SlackWeb;
        yield* web.call(
          teamId,
          request.following
            ? "subscriptions.thread.add"
            : "subscriptions.thread.remove",
          { channel: request.conversationId, thread_ts: request.rootId },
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
          return yield* new SlackNotDone({
            reason: "Slack only follows threads that have replies",
          });
        }
        return yield* confirmed(subscribed === request.following);
      }),
  },
  MarkThreadRead: {
    resync: false,
    run: (teamId, request) =>
      Effect.flatMap(SlackWeb, (web) =>
        web.call(
          teamId,
          "subscriptions.thread.mark",
          {
            channel: request.conversationId,
            thread_ts: request.rootId,
            ts: request.messageId,
            read: "1",
          },
          Acknowledged
        )
      ).pipe(Effect.asVoid),
  },
  SetSaved: { resync: true, run: setSaved },
  /* Draft writes land in Avazal from the composer; resyncing on every keystroke burst is waste. */
  SetDraft: {
    resync: false,
    run: (teamId, request) => Effect.asVoid(writeDraft(teamId, request)),
  },
};
