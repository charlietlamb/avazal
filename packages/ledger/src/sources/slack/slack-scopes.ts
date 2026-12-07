export const BOT_SCOPES = [
  "channels:read",
  "channels:history",
  "channels:join",
  "chat:write",
  "users:read",
  "users:read.email",
] as const;

export const EVENTS_PATH = "/slack/events";
export const SHARED_EVENTS_PATH = "/webhooks/slack/events";
