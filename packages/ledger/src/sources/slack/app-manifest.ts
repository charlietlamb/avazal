export const BOT_SCOPES = [
  "channels:read",
  "channels:history",
  "channels:join",
  "chat:write",
  "users:read",
  "users:read.email",
] as const;

export const BOT_EVENTS = [
  "message.channels",
  "member_joined_channel",
  "channel_left",
  "channel_rename",
  "channel_archive",
  "channel_unarchive",
  "channel_deleted",
  "channel_shared",
  "channel_unshared",
  "app_home_opened",
  "app_uninstalled",
  "tokens_revoked",
] as const;

export const EVENTS_PATH = "/webhooks/slack/events";
export const INTERACTIONS_PATH = "/webhooks/slack/interactions";
export const INSTALL_PATH = "/slack/install";
export const CALLBACK_PATH = "/slack/oauth/callback";

export const appManifest = (apiOrigin: URL, name: string) => {
  const at = (path: string) => new URL(path, apiOrigin).href;
  return {
    display_information: {
      name,
      description:
        "Records the Slack channels you choose into your Avazal ledger",
    },
    features: {
      app_home: {
        home_tab_enabled: true,
        messages_tab_enabled: false,
        messages_tab_read_only_enabled: false,
      },
      bot_user: { display_name: "Avazal Ledger", always_online: false },
    },
    oauth_config: {
      redirect_urls: [at(CALLBACK_PATH)],
      scopes: { bot: [...BOT_SCOPES] },
    },
    settings: {
      event_subscriptions: {
        request_url: at(EVENTS_PATH),
        bot_events: [...BOT_EVENTS],
      },
      interactivity: { is_enabled: true, request_url: at(INTERACTIONS_PATH) },
      org_deploy_enabled: true,
      socket_mode_enabled: false,
      token_rotation_enabled: false,
    },
  };
};
