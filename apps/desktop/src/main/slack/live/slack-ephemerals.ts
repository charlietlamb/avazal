import { ExternalId } from "@avazal/schema/chat/ids";
import type {
  SlackEphemeral,
  SlackEphemeralEvent,
} from "@avazal/schema/desktop/slack/slack-command-requests";
import { messageFields } from "@avazal/slack/mapping/history/from-history";
import {
  SlackBotProfile,
  SlackMessage,
} from "@avazal/slack/schemas/messages/message";
import { Context, Effect, Layer, Schema } from "effect";
import type { EphemeralChanged } from "./slack-live-frames";

const SLACKBOT = "USLACKBOT";
const MS_PER_SECOND = 1000;

export class SlackEphemerals extends Context.Tag(
  "@avazal/desktop/SlackEphemerals"
)<
  SlackEphemerals,
  { readonly publish: (event: SlackEphemeralEvent) => Effect.Effect<void> }
>() {}

export const slackEphemeralsLayer = (
  publish: (event: SlackEphemeralEvent) => void
) =>
  Layer.succeed(
    SlackEphemerals,
    SlackEphemerals.of({
      publish: (event) => Effect.sync(() => publish(event)),
    })
  );

export interface EphemeralTarget {
  readonly conversationId: string;
  readonly threadRootId: string | null;
  readonly workspaceId: string;
}

const ephemeralOf = (
  target: EphemeralTarget,
  message: SlackMessage
): SlackEphemeral => ({
  workspaceId: target.workspaceId,
  conversationId: ExternalId.make(target.conversationId),
  threadRootId:
    target.threadRootId === null ? null : ExternalId.make(target.threadRootId),
  botId: message.bot_id ?? null,
  message: {
    ...messageFields(ExternalId.make(message.ts), message),
    thread: null,
  },
});

export const BotInfo = Schema.Struct({ bot: SlackBotProfile });

const shownMessage = (frame: EphemeralChanged) => {
  if ("deleted_ts" in frame) {
    return null;
  }
  return "message" in frame ? frame.message : frame;
};

/* Some apps, Giphy among them, send previews without their profile; Slack's client looks the bot up. */
export const unprofiledBot = (frame: EphemeralChanged) => {
  const message = shownMessage(frame);
  return message?.bot_id === undefined || message.bot_profile !== undefined
    ? null
    : message.bot_id;
};

export const ephemeralEvent = (
  workspaceId: string,
  frame: EphemeralChanged,
  profile?: SlackBotProfile
): SlackEphemeralEvent => {
  if ("deleted_ts" in frame) {
    return {
      _tag: "Removed",
      workspaceId,
      conversationId: ExternalId.make(frame.channel),
      messageId: ExternalId.make(frame.deleted_ts),
    };
  }
  const message = "message" in frame ? frame.message : frame;
  return {
    _tag: "Shown",
    ...ephemeralOf(
      {
        workspaceId,
        conversationId: frame.channel,
        threadRootId: message.thread_ts ?? null,
      },
      { ...message, bot_profile: message.bot_profile ?? profile }
    ),
  };
};

const decodeMessage = Schema.decodeSync(SlackMessage);

export const tsAt = (at: number) => (at / MS_PER_SECOND).toFixed(6);

/* Slack's own commands answer inline with mrkdwn; it reads as Slackbot, as it does in Slack. */
export const slackbotReply = (
  target: EphemeralTarget,
  response: string,
  at: number
) =>
  ephemeralOf(
    target,
    decodeMessage({
      ts: tsAt(at),
      user: SLACKBOT,
      text: response,
    })
  );
