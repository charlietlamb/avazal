import { Context, Effect, Layer, Schema } from "effect";
import type { TriggerChannel } from "../schema/trigger";

export class SendFailed extends Schema.TaggedError<SendFailed>()("SendFailed", {
  reason: Schema.String,
  retryable: Schema.Boolean,
  maybeSent: Schema.Boolean,
}) {}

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
  readonly slackPreview?: {
    readonly eventId: string;
    readonly sourceId: string;
    readonly text: string;
  };
  readonly text: string;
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
    readonly send: (message: Message) => Effect.Effect<Sent, SendFailed>;
    readonly zone: (owner: Owner) => Effect.Effect<string>;
  }
>() {}

export const DEFAULT_ZONE = "UTC";

export const SlackSenderOff = Layer.succeed(SlackSender, {
  channels: () => Effect.succeed([]),
  send: () => Effect.fail(refused("slack_not_configured")),
  zone: () => Effect.succeed(DEFAULT_ZONE),
});
