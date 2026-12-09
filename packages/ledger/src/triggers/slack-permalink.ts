import {
  parseSlackLink,
  slackRedirectUrl,
  unescapeMrkdwn,
} from "@avazal/search/text/slack";
import { Array as Arr, Effect, Option } from "effect";
import type { Owner, SlackSender } from "./slack-sender";

const SLACK_REDIRECT = /https:\/\/slack\.com\/app_redirect\?[^\s|<>]+/g;
const TEAM_ID = /^T[A-Z0-9]+$/;
const CHANNEL_ID = /^[CGD][A-Z0-9]+$/;
const MESSAGE_TS = /^\d{10,12}\.\d{6}$/;

export const slackSource = (value: string | undefined, channelId?: string) => {
  const link = value === undefined ? null : parseSlackLink(value);
  const team = link?.team ?? "";
  const channel = link?.channel ?? "";
  const messageTs = link?.message ?? "";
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
  return {
    channel,
    messageTs,
    url: slackRedirectUrl(team, channel, messageTs),
  };
};

export const withPermalinks = (
  text: string,
  resolve: (
    channel: string,
    messageTs: string
  ) => Effect.Effect<Option.Option<string>>
) =>
  Effect.forEach(
    new Set(text.match(SLACK_REDIRECT)),
    (written) => {
      const source = slackSource(unescapeMrkdwn(written));
      return source === undefined
        ? Effect.succeedNone
        : Effect.map(
            resolve(source.channel, source.messageTs),
            Option.map((permalink) => [written, permalink] as const)
          );
    },
    { concurrency: "unbounded" }
  ).pipe(
    Effect.map((found) => {
      const permalinks = new Map(Arr.getSomes(found));
      return text.replace(
        SLACK_REDIRECT,
        (written) => permalinks.get(written) ?? written
      );
    })
  );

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
