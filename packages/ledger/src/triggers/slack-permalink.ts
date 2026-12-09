import { Effect, Option } from "effect";
import type { Owner, SlackSender } from "./slack-sender";

const TEAM_ID = /^T[A-Z0-9]+$/;
const CHANNEL_ID = /^[CGD][A-Z0-9]+$/;
const MESSAGE_TS = /^\d{10,12}\.\d{6}$/;

export const slackSource = (value: string | undefined, channelId?: string) => {
  if (value === undefined || !URL.canParse(value)) {
    return;
  }
  const parsed = new URL(value);
  if (
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.origin !== "https://slack.com" ||
    parsed.pathname !== "/app_redirect"
  ) {
    return;
  }
  const team = parsed.searchParams.get("team") ?? "";
  const channel = parsed.searchParams.get("channel") ?? "";
  const messageTs = parsed.searchParams.get("message_ts") ?? "";
  if (
    !(
      TEAM_ID.test(team) &&
      CHANNEL_ID.test(channel) &&
      (channelId === undefined || channel === channelId) &&
      MESSAGE_TS.test(messageTs)
    )
  ) {
    return;
  }
  const params = new URLSearchParams({ team, channel, message_ts: messageTs });
  return {
    channel,
    messageTs,
    url: `https://slack.com/app_redirect?${params}`,
  };
};

export const slackPermalink = (
  sender: typeof SlackSender.Service,
  owner: Owner,
  value: string | undefined,
  channelId?: string
) => {
  const source = slackSource(value, channelId);
  return source === undefined
    ? Effect.succeed(Option.none<string>())
    : Effect.map(
        sender.permalink(owner, source.channel, source.messageTs),
        (permalink) =>
          Option.some(Option.getOrElse(permalink, () => source.url))
      );
};
