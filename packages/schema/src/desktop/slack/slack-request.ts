import { Schema } from "effect";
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
import { ReadListComments, WriteListView } from "./slack-list-requests";
import { SendMessage } from "./slack-message-requests";
import {
  MarkThreadRead,
  SetDraft,
  SetFollowing,
  SetMuted,
  SetSaved,
} from "./slack-personal-requests";

export const SlackRequest = Schema.Union(
  SetMuted,
  SetFollowing,
  MarkThreadRead,
  SetSaved,
  SetDraft,
  WriteListView,
  ReadListComments,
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

/* Each member carries its own result schemas; this widens one so the exit can be (de)serialized generically. */
export const resultOf = (request: SlackRequest) =>
  request as unknown as Schema.WithResult<
    unknown,
    unknown,
    SlackFailure,
    typeof SlackFailure.Encoded,
    never
  >;
