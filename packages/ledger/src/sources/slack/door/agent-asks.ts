import { Option } from "effect";
import type { SlackEvent } from "../events/slack-events";

export interface AgentAsk {
  readonly channel: string;
  readonly direct: boolean;
  readonly text: string;
  readonly ts: string;
  readonly user: string;
}

interface Posted {
  readonly bot_id?: string | undefined;
  readonly channel: string;
  readonly subtype?: string | undefined;
  readonly text?: string | undefined;
  readonly ts: string;
  readonly user?: string | undefined;
}

const askBy = (event: Posted, direct: boolean) =>
  event.subtype === undefined && event.bot_id === undefined
    ? Option.map(
        Option.fromNullable(event.user),
        (user): AgentAsk => ({
          channel: event.channel,
          direct,
          text: event.text ?? "",
          ts: event.ts,
          user,
        })
      )
    : Option.none();

export const agentAskOf = (event: SlackEvent): Option.Option<AgentAsk> => {
  if (event.type === "app_mention") {
    return askBy(event, false);
  }
  return event.type === "message" && event.channel_type === "im"
    ? askBy(event, true)
    : Option.none();
};
