import { Schema } from "effect";
import { ReadCanvasComments } from "./slack-canvas-requests";
import {
  ConvertToPrivate,
  ReadAgentMembers,
  ReadChannelAutomations,
  ReadChannelPrefs,
} from "./slack-channel-requests";
import {
  ListCommands,
  PressAppAction,
  RunCommand,
} from "./slack-command-requests";
import { ReadConnectInvitations } from "./slack-connect-requests";
import type { SlackFailure } from "./slack-failure";
import {
  CreateListColumn,
  DeleteListColumn,
  ReadListComments,
  RenameListColumn,
  SetListItemArchived,
  WriteListView,
} from "./slack-list-requests";
import { SendMessage } from "./slack-message-requests";
import {
  MarkThreadRead,
  ReadTimeZone,
  SetDraft,
  SetFollowing,
  SetMuted,
  SetSaved,
  SetTimeZone,
} from "./slack-personal-requests";

export const SlackRequest = Schema.Union(
  SetMuted,
  ReadTimeZone,
  SetTimeZone,
  SetFollowing,
  MarkThreadRead,
  SetSaved,
  SetDraft,
  WriteListView,
  SetListItemArchived,
  ReadListComments,
  CreateListColumn,
  RenameListColumn,
  DeleteListColumn,
  ReadCanvasComments,
  SendMessage,
  ReadAgentMembers,
  ReadChannelAutomations,
  ReadChannelPrefs,
  ConvertToPrivate,
  ReadConnectInvitations,
  RunCommand,
  ListCommands,
  PressAppAction
);
export type SlackRequest = typeof SlackRequest.Type;
export type SlackRequestTag = SlackRequest["_tag"];

export function resultOf<R extends SlackRequest>(
  request: R
): Schema.WithResult<
  Schema.WithResult.Success<R>,
  Schema.WithResult.SuccessEncoded<R>,
  SlackFailure,
  typeof SlackFailure.Encoded,
  never
>;
export function resultOf(request: SlackRequest): Schema.WithResult.All {
  return Schema.asWithResult(request);
}
