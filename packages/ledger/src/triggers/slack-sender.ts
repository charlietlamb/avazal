import { Context, Effect, Layer, Option, Schema } from "effect";
import type { TriggerChannel } from "../schema/trigger";

export class SendFailed extends Schema.TaggedError<SendFailed>()("SendFailed", {
  reason: Schema.String,
  retryable: Schema.Boolean,
  maybeSent: Schema.Boolean,
}) {}

export const NO_SLACK = "no_slack_connection";
export const NO_BOT = "slack_bot_not_connected";
export const REINSTALL = "slack_reinstall_needed";
export const CHANNEL_GONE = "slack_channel_unavailable";
export const NOT_IN_CHANNEL = "slack_not_in_channel";

export const refused = (reason: string) =>
  new SendFailed({ reason, retryable: false, maybeSent: false });

export interface Owner {
  readonly orgId: string;
  readonly ownerId: string;
}

export interface Message extends Owner {
  readonly destination: string;
  readonly reason: string;
  readonly refs?: readonly string[];
  readonly text: string;
  readonly unfurl?: boolean;
}

export interface SourceEvent {
  readonly eventId: string;
  readonly sourceId: string;
}

export interface Sent {
  readonly channel: string;
  readonly ts: string;
}

export class SlackSender extends Context.Tag("@avazal/ledger/SlackSender")<
  SlackSender,
  {
    readonly channels: (
      owner: Owner
    ) => Effect.Effect<readonly TriggerChannel[], SendFailed>;
    readonly permalink: (
      owner: Owner,
      channel: string,
      messageTs: string
    ) => Effect.Effect<Option.Option<string>>;
    readonly send: (message: Message) => Effect.Effect<Sent, SendFailed>;
    readonly visible: (
      owner: Owner,
      source: SourceEvent
    ) => Effect.Effect<boolean>;
    readonly zone: (owner: Owner) => Effect.Effect<string>;
  }
>() {}

export const DEFAULT_ZONE = "UTC";

export const SlackSenderOff = Layer.succeed(SlackSender, {
  channels: () => Effect.succeed([]),
  permalink: () => Effect.succeed(Option.none()),
  send: () => Effect.fail(refused("slack_not_configured")),
  visible: () => Effect.succeed(false),
  zone: () => Effect.succeed(DEFAULT_ZONE),
});
