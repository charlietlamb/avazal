import type {
  ChannelApp,
  ChannelAppKind,
} from "@avazal/schema/desktop/slack/slack-channel-requests";
import { Effect, Schema } from "effect";
import { SlackWeb } from "../transport/web-api";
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
  id: Schema.String,
  name: Schema.String,
  desc: text,
  is_agent_app: flag,
  is_ai_app: flag,
  is_workflow_app: flag,
  icons: Schema.optionalWith(
    Schema.Record({ key: Schema.String, value: Schema.Unknown }),
    { default: () => ({}) }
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

const kindOf = (app: typeof WireApp.Type): ChannelAppKind => {
  if (app.is_agent_app) {
    return "agent";
  }
  if (app.is_ai_app) {
    return "ai";
  }
  return app.is_workflow_app ? "workflow" : "app";
};

const ICON_SIZES = ["image_72", "image_48", "image_96", "image_36"] as const;
const iconOf = (icons: Readonly<Record<string, unknown>>) => {
  const found = ICON_SIZES.map((size) => icons[size]).find(
    (url) => typeof url === "string" && url !== ""
  );
  return typeof found === "string" ? found : null;
};

const toApp = (app: typeof WireApp.Type): ChannelApp => ({
  id: app.id,
  name: app.name,
  description: app.desc ?? "",
  kind: kindOf(app),
  iconUrl: iconOf(app.icons),
});

export const channelHandlers: SlackHandlers<
  | "ReadChannelApps"
  | "ReadChannelAutomations"
  | "ReadChannelPrefs"
  | "ConvertToPrivate"
> = {
  ReadChannelApps: {
    resync: false,
    run: (teamId, { conversationId }) =>
      Effect.flatMap(SlackWeb, (web) =>
        web.call(teamId, "aiApps.list", { channel: conversationId }, AppsListed)
      ).pipe(Effect.map(({ apps }) => apps.map(toApp))),
  },
  ReadChannelAutomations: {
    resync: false,
    run: (teamId, { conversationId }) =>
      Effect.flatMap(SlackWeb, (web) =>
        web.call(
          teamId,
          "workflows.triggers.list",
          { channel_id: conversationId },
          TriggersListed
        )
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
      Effect.flatMap(SlackWeb, (web) =>
        web.call(
          teamId,
          "conversations.listPrefs",
          { channel: conversationId },
          PrefsListed
        )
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
      Effect.flatMap(SlackWeb, (web) =>
        web.call(
          teamId,
          "conversations.convertToPrivate",
          { channel: conversationId },
          Acknowledged
        )
      ).pipe(Effect.asVoid),
  },
};
