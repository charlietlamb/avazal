export const SLACK_AUTH_ERRORS: ReadonlySet<string> = new Set([
  "invalid_auth",
  "not_authed",
  "token_revoked",
  "token_expired",
  "account_inactive",
]);

export const SLACK_TRANSIENT_ERRORS: ReadonlySet<string> = new Set([
  "internal_error",
  "fatal_error",
  "service_unavailable",
  "request_timeout",
]);

export const SLACK_CONVERSATION_REFUSALS: ReadonlySet<string> = new Set([
  "channel_not_found",
  "not_in_channel",
  "access_denied",
]);
