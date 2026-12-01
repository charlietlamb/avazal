import { SlackUnconfirmed } from "@avazal/schema/desktop/slack/slack-failure";
import { Effect, Schema } from "effect";

export const Acknowledged = Schema.Struct({});

const UNCONFIRMED = new SlackUnconfirmed({
  reason: "Slack didn't confirm the change",
});

/* Slack often answers ok while ignoring a write, so handlers read the state back and confirm it. */
export const confirmed = (matches: boolean) =>
  matches ? Effect.void : Effect.fail(UNCONFIRMED);

export const confirmedValue = <A>(value: A | undefined) =>
  value === undefined ? Effect.fail(UNCONFIRMED) : Effect.succeed(value);
