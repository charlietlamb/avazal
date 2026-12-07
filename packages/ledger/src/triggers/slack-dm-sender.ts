import { Context, Effect, Layer, Schema } from "effect";

export class DmFailed extends Schema.TaggedError<DmFailed>()("DmFailed", {
  reason: Schema.String,
  retryable: Schema.Boolean,
  maybeSent: Schema.Boolean,
}) {}

export const refused = (reason: string) =>
  new DmFailed({ reason, retryable: false, maybeSent: false });

export interface Dm {
  readonly orgId: string;
  readonly personId: string;
  readonly text: string;
}

export interface DmSent {
  readonly channel: string;
  readonly ts: string;
}

export class SlackDmSender extends Context.Tag("@avazal/ledger/SlackDmSender")<
  SlackDmSender,
  { readonly send: (dm: Dm) => Effect.Effect<DmSent, DmFailed> }
>() {}

export const SlackDmOff = Layer.succeed(SlackDmSender, {
  send: () => Effect.fail(refused("slack_not_configured")),
});
