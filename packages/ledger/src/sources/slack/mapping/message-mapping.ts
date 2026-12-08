import type { MessageCore } from "../events/slack-events";
import type { ChannelRecord } from "../events/stored-slack";
import { actorOf, type People, personFields } from "./message-people";
import { compact, provenanceOf } from "./provenance";
import {
  attachmentsOf,
  filesOf,
  labelled,
  linksOf,
  mentionsOf,
} from "./text-signals";

export const messageSubject = (channel: string, ts: string) =>
  `slack:${channel}:${ts}`;

export const messageKey = (channel: string, ts: string) => `${channel}:${ts}`;

export const isoOf = (ts: string) => new Date(Number(ts) * 1000).toISOString();

const permalink = (channel: ChannelRecord, ts: string) =>
  `https://slack.com/app_redirect?team=${channel.teamId}&channel=${channel.id}&message_ts=${ts}`;

export const isAgentMessage = (message: MessageCore) =>
  message.bot_id !== undefined ||
  message.app_id !== undefined ||
  message.subtype === "bot_message";

const authoredFields = (message: MessageCore) => {
  const text = message.text ?? "";
  return {
    mentions: mentionsOf(text),
    links: linksOf(text),
    files: filesOf(message.files ?? []),
    attachments: attachmentsOf(message.attachments ?? []),
  };
};

const parentOf = (channel: ChannelRecord, message: MessageCore) =>
  message.thread_ts !== undefined && message.thread_ts !== message.ts
    ? messageSubject(channel.id, message.thread_ts)
    : undefined;

const dataOf = (
  channel: ChannelRecord,
  message: MessageCore,
  extra: Record<string, unknown>
) => {
  const parent = parentOf(channel, message);
  const fields = compact({
    ts: message.ts,
    threadTs: message.thread_ts,
    channel: channel.id,
    channelName: channel.name || undefined,
    channelTopic: channel.topic || undefined,
    teamId: channel.teamId,
    restricted: channel.restricted || undefined,
    parent,
    replyCount: message.reply_count,
    replyUsersCount: message.reply_users_count,
    author: message.user,
    botId: message.bot_id,
    subtype: message.subtype,
    ...authoredFields(message),
    ...extra,
  });
  return {
    ...fields,
    provenance: provenanceOf(
      fields,
      isAgentMessage(message) ? "agent" : "human",
      (message.text ?? "") !== ""
    ),
  };
};

export const base = (
  channel: ChannelRecord,
  message: MessageCore,
  occurredTs: string,
  author: { readonly people: People; readonly user: string | undefined },
  extra: Record<string, unknown>
) => {
  const data = dataOf(channel, message, extra);
  const parent = parentOf(channel, message);
  return {
    refTier: "verified" as const,
    target: channel.id,
    event: {
      subject: messageSubject(channel.id, message.ts),
      occurredAt: isoOf(occurredTs),
      actor: actorOf(channel, author.people, author.user, message.bot_id),
      url: permalink(channel, message.ts),
      text: message.text ? labelled(message.text, author.people) : undefined,
      data,
      refs: parent === undefined ? [] : [{ to: parent, rel: "replies_to" }],
    },
  };
};

export const where = (channel: ChannelRecord) =>
  channel.name === "" ? channel.id : `#${channel.name}`;

export const postOf = (
  channel: ChannelRecord,
  message: MessageCore,
  people: People = {}
) => {
  const mapped = base(
    channel,
    message,
    message.ts,
    { people, user: message.user },
    personFields(people, message.user, message.bot_profile)
  );
  return {
    ...mapped,
    slot: `message:${message.ts}`,
    eventKey: messageKey(channel.id, message.ts),
    event: {
      ...mapped.event,
      type: "slack.message.posted",
      title: `Message in ${where(channel)}`,
    },
  };
};
