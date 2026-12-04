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
