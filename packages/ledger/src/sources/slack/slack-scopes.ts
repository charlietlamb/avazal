export const USER_SCOPES = [
  "channels:read",
  "channels:history",
  "groups:read",
  "groups:history",
  "users:read",
  "users:read.email",
] as const;

export const BOT_SCOPES = [
  "app_mentions:read",
  "im:history",
  "im:read",
  "im:write",
  "channels:read",
  "channels:history",
  "channels:join",
  "chat:write",
  "users:read",
  "users:read.email",
] as const;

export const EVENTS_PATH = "/slack/events";
export const SHARED_EVENTS_PATH = "/webhooks/slack/events";
