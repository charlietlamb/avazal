import { ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Schema } from "effect";
import { callSlack } from "../transport/web-api";
import { Acknowledged } from "./confirm";
import type { SlackHandlers } from "./slack-handler";

const flag = Schema.optionalWith(Schema.Boolean, { default: () => false });
const text = Schema.optionalWith(Schema.NullOr(Schema.String), {
  default: () => null,
});
const types = Schema.optionalWith(
  Schema.Struct({
    type: Schema.optionalWith(Schema.Array(Schema.String), {
      default: () => [],
    }),
  }),
  { default: () => ({ type: [] }) }
);

const WireApp = Schema.Struct({
  is_shown_as_agent: flag,
  bot_user: Schema.optionalWith(
    Schema.NullOr(Schema.Struct({ id: ExternalId })),
    {
      default: () => null,
    }
  ),
});
const AppsListed = Schema.Struct({
  apps: Schema.optionalWith(Schema.Array(WireApp), { default: () => [] }),
});

const WireTrigger = Schema.Struct({
  id: Schema.String,
  name: text,
  description: text,
  workflow: Schema.optionalWith(
    Schema.Struct({ title: text, description: text }),
    { default: () => ({ title: null, description: null }) }
  ),
});
const TriggersListed = Schema.Struct({
  triggers: Schema.optionalWith(Schema.Array(WireTrigger), {
    default: () => [],
  }),
});

const PrefsListed = Schema.Struct({
  prefs: Schema.Struct({
    who_can_post: types,
    can_thread: types,
    can_huddle: flag,
    can_upload_files: flag,
    enable_at_channel: flag,
  }),
});

export const channelHandlers: SlackHandlers<
  | "ReadAgentMembers"
  | "ReadChannelAutomations"
  | "ReadChannelPrefs"
  | "ConvertToPrivate"
> = {
  ReadAgentMembers: {
    resync: false,
    run: (teamId) =>
      callSlack(teamId, "aiApps.list", {}, AppsListed).pipe(
        Effect.map(({ apps }) =>
          apps.flatMap((app) =>
            app.is_shown_as_agent && app.bot_user !== null
              ? [app.bot_user.id]
              : []
          )
        )
      ),
  },
  ReadChannelAutomations: {
    resync: false,
    run: (teamId, { conversationId }) =>
      callSlack(
        teamId,
        "workflows.triggers.list",
        { channel_id: conversationId },
        TriggersListed
      ).pipe(
        Effect.map(({ triggers }) =>
          triggers.map((trigger) => ({
            id: trigger.id,
            name: trigger.name ?? trigger.workflow.title ?? "Untitled workflow",
            description:
              trigger.description ?? trigger.workflow.description ?? "",
          }))
        )
      ),
  },
  ReadChannelPrefs: {
    resync: false,
    run: (teamId, { conversationId }) =>
      callSlack(
        teamId,
        "conversations.listPrefs",
        { channel: conversationId },
        PrefsListed
      ).pipe(
        Effect.map(({ prefs }) => ({
          whoCanPost: prefs.who_can_post.type,
          canThread: prefs.can_thread.type,
          canHuddle: prefs.can_huddle,
          canUploadFiles: prefs.can_upload_files,
          atChannel: prefs.enable_at_channel,
        }))
      ),
  },
  ConvertToPrivate: {
    resync: true,
    run: (teamId, { conversationId }) =>
      callSlack(
        teamId,
        "conversations.convertToPrivate",
        { channel: conversationId },
        Acknowledged
      ).pipe(Effect.asVoid),
  },
};
