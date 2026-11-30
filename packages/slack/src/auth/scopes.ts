export const REQUIRED_USER_SCOPES = [
  "channels:history",
  "groups:history",
  "im:history",
  "mpim:history",
  "channels:read",
  "groups:read",
  "im:read",
  "mpim:read",
  "channels:write",
  "groups:write",
  "im:write",
  "mpim:write",
  "chat:write",
  "reactions:read",
  "reactions:write",
  "users:read",
  "users:read.email",
  "users.profile:read",
  "team:read",
  "emoji:read",
  "pins:read",
  "pins:write",
  "usergroups:read",
  "bookmarks:read",
  "bookmarks:write",
  "users.profile:write",
  "users:write",
  "dnd:read",
  "dnd:write",
] as const;

export const OPTIONAL_USER_SCOPES = [
  "usergroups:write",
  "files:read",
  "files:write",
  "search:read",
  "canvases:read",
  "canvases:write",
  "lists:read",
  "lists:write",
] as const;

export const USER_SCOPES: readonly string[] = [
  ...REQUIRED_USER_SCOPES,
  ...OPTIONAL_USER_SCOPES,
];

export const authorizationParams = (): Record<string, string> => ({
  user_scope: USER_SCOPES.join(","),
});

export const SLACK_CONNECT_PROVIDER_ID = "slack-connect";
export const SLACK_SIGNIN_PROVIDER_ID = "slack-signin";
export const SLACK_SIGNIN_SCOPES = ["openid", "email", "profile"] as const;
export const BOT_SCOPES = [
  "chat:write",
  "chat:write.customize",
  "chat:write.public",
  "users:read",
  "users:read.email",
  "conversations.connect:write",
  "conversations.connect:manage",
  "app_mentions:read",
  "channels:history",
  "channels:read",
  "im:history",
  "im:read",
  "im:write",
  "reactions:write",
  "links:read",
  "links:write",
  "commands",
] as const;

export const BOT_EVENTS = [
  "app_home_opened",
  "app_mention",
  "app_uninstalled",
  "link_shared",
  "message.im",
  "shared_channel_invite_accepted",
  "tokens_revoked",
] as const;

export const MESSAGE_SHORTCUT = "avazal_actions";

export const UNFURL_DOMAIN = "avazal.com";
