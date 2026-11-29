import { type ChatWriteError, Rejected } from "@avazal/chat/domain/errors";
import { RateLimited } from "@avazal/schema/providers/errors";
import { Duration } from "effect";
import type { WireError } from "./wire";

const REASONS: Readonly<Record<string, string>> = {
  not_in_channel: "You're not in this conversation in Slack",
  channel_not_found: "This conversation no longer exists in Slack",
  message_not_found: "This message no longer exists in Slack",
  is_archived: "This channel is archived",
  restricted_action: "Your Slack workspace doesn't allow this",
  restricted_action_read_only_channel: "Only some people can post here",
  restricted_action_thread_only_channel: "Replies are turned off here",
  cant_update_message: "You can't edit this message",
  cant_delete_message: "You can't delete this message",
  edit_window_closed: "It's too late to edit this message",
  msg_too_long: "This message is too long",
  too_many_attachments: "Too many files on one message",
  too_many_pins: "This conversation has too many pins",
  time_in_past: "Pick a time in the future",
  time_too_far: "Pick a time within 120 days",
  invalid_scheduled_message_id:
    "This scheduled message was already sent or deleted",
  bad_image: "Slack could not read this image. Choose another PNG, JPEG or GIF",
  too_large: "Choose an image no larger than 1024 pixels",
  too_many_frames: "Choose a still image or a shorter GIF",
  missing_scope: "Avazal needs more Slack permissions. Reconnect Slack",
  file_not_found: "This file is no longer available",
  name_taken: "That name is already taken",
  invalid_name: "Use lowercase letters, numbers, hyphens and underscores",
  invalid_name_specials:
    "Use lowercase letters, numbers, hyphens and underscores",
  invalid_name_required: "Give it a name",
  invalid_name_maxlength: "Names can be up to 80 characters",
  cant_archive_general: "The general channel can't be archived",
  cant_leave_general: "Everyone stays in the general channel",
  cant_kick_from_general: "Everyone stays in the general channel",
  cant_kick_self: "Leave the channel instead",
  cant_invite_self: "You're already here",
  not_authorized: "Your Slack role doesn't allow this",
  user_is_restricted: "Guests can't do this",
  method_not_supported_for_channel_type:
    "This conversation doesn't support that",
  channel_is_archived: "This channel is archived",
  not_allowed: "Your Slack plan doesn't include this",
  not_allowed_token_type: "Your Slack plan doesn't include this",
  feature_not_enabled: "This Slack feature is off for your workspace",
  team_not_allowed: "Your Slack plan doesn't include this",
  paid_teams_only: "Your Slack plan doesn't include this",
  unknown_method: "Slack doesn't offer this to Avazal yet",
  not_found: "This is no longer available in Slack",
  list_not_found: "This list is no longer available",
  canvas_not_found: "This canvas is no longer available",
  free_team_canvas_tab_already_exists:
    "Slack's free plan allows one canvas per channel",
  free_teams_cannot_create_standalone_canvases:
    "Slack's free plan only allows canvases in channels",
  team_tier_cannot_create_channel_canvases:
    "Your Slack plan doesn't include channel canvases",
  canvas_disabled_user_team: "Canvases are turned off in your Slack workspace",
  canvas_creation_failed: "Slack couldn't create the canvas. Try again",
  over_column_maximum: "This list has too many fields",
  over_title_length_maximum: "That name is too long",
  invalid_link: "Use a full link starting with https://",
  bookmark_not_found: "This bookmark no longer exists",
  too_many_bookmarks: "This conversation has too many bookmarks",
  access_denied: "You don't have access to this in Slack",
  no_permission: "You don't have permission to do this in Slack",
  team_access_not_granted: "Avazal doesn't have access to this Slack workspace",
  org_login_required: "Your Slack workspace is being migrated. Try again later",
  invalid_trigger_id: "That took too long in Slack. Try again",
  expired_trigger_id: "That took too long in Slack. Try again",
  cannot_dm_bot: "Avazal can't message a bot",
};

const RETRY_LATER: ReadonlyMap<string, Duration.Duration> = new Map([
  ["views_publish_rate_limited", Duration.seconds(1)],
]);

const refusalOf = (code: string): ChatWriteError => {
  const retryAfter = RETRY_LATER.get(code);
  return retryAfter === undefined
    ? new Rejected({ reason: REASONS[code] ?? code, code })
    : new RateLimited({ retryAfter });
};

export const mapWriteError = (error: WireError): ChatWriteError =>
  error._tag === "SlackApiError" ? refusalOf(error.error) : error;
