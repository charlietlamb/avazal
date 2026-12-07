import type { MessageCore } from "../events/slack-events";
import type { ChannelRecord, SlackPerson } from "../events/stored-slack";
import { mentionsOf } from "./text-signals";

export type People = Readonly<Record<string, SlackPerson>>;

export const actorOf = (
  channel: ChannelRecord,
  people: People,
  user: string | undefined,
  bot: string | undefined
) => {
  if (user !== undefined && people[user]?.bot !== true) {
    return `slack:user:${channel.teamId}:${user}`;
  }
  const id = bot ?? user;
  return id === undefined ? undefined : `slack:bot:${channel.teamId}:${id}`;
};

export const personFields = (
  people: People,
  user: string | undefined,
  bot?: MessageCore["bot_profile"]
) => {
  const person = user === undefined ? undefined : people[user];
  return {
    actorName: person?.name ?? bot?.name,
    actorImage: person?.image ?? bot?.icons?.image_72,
  };
};

export const usersOf = (message: MessageCore | undefined) =>
  [
    message?.user,
    message?.edited?.user,
    ...mentionsOf(message?.text ?? ""),
  ].filter((user): user is string => user !== undefined);
