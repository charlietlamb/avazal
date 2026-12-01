export const SLACK_AUTH_ERRORS: ReadonlySet<string> = new Set([
  "invalid_auth",
  "not_authed",
  "token_revoked",
  "token_expired",
  "account_inactive",
]);

export const SLACK_NOT_VISIBLE_ERRORS: ReadonlySet<string> = new Set([
  "access_denied",
  "channel_not_found",
  "file_deleted",
  "file_not_found",
  "is_archived",
  "message_not_found",
  "missing_scope",
  "not_in_channel",
  "not_visible",
  "thread_not_found",
]);

export const SLACK_TRANSIENT_ERRORS: ReadonlySet<string> = new Set([
  "internal_error",
  "fatal_error",
  "service_unavailable",
  "request_timeout",
]);
