import { Option } from "effect";
import type { SlackEvent } from "../events/slack-events";

export interface AgentAsk {
  readonly channel: string;
  readonly direct: boolean;
  readonly ts: string;
  readonly user: string;
}

const askBy = (
  user: string | undefined,
  event: { readonly channel: string; readonly ts: string },
  direct: boolean
) =>
  Option.map(
    Option.fromNullable(user),
    (asker): AgentAsk => ({
      channel: event.channel,
      direct,
      ts: event.ts,
      user: asker,
    })
  );

export const agentAskOf = (event: SlackEvent): Option.Option<AgentAsk> => {
  if (event.type === "app_mention") {
    return askBy(event.user, event, false);
  }
  return event.type === "message" &&
    event.channel_type === "im" &&
    event.subtype === undefined &&
    event.bot_id === undefined
    ? askBy(event.user, event, true)
    : Option.none();
};
