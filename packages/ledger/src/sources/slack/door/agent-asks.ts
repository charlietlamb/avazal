import { Option } from "effect";
import type { SlackEvent } from "../events/slack-events";

export interface AgentAsk {
  readonly channel: string;
  readonly direct: boolean;
  readonly text: string;
  readonly threadTs?: string | undefined;
  readonly ts: string;
  readonly user: string;
}

export const agentAskOf = (event: SlackEvent): Option.Option<AgentAsk> => {
  const direct = event.type === "message" && event.channel_type === "im";
  if (
    !(direct || event.type === "app_mention") ||
    event.subtype !== undefined ||
    event.bot_id !== undefined ||
    event.user === undefined
  ) {
    return Option.none();
  }
  return Option.some({
    channel: event.channel,
    direct,
    text: event.text ?? "",
    threadTs: event.thread_ts,
    ts: event.ts,
    user: event.user,
  });
};
