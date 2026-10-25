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
  "team.preferences:read",
  "usergroups:read",
  "bookmarks:read",
  "bookmarks:write",
  "users.profile:write",
  "users:write",
  "dnd:read",
  "dnd:write",
  "team.billing:read",
] as const;

export const OPTIONAL_USER_SCOPES = [
  "files:read",
  "files:write",
  "search:read",
  "usergroups:write",
  "canvases:read",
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
