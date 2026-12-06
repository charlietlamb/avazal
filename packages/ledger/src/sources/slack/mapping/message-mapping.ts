import type { MessageCore } from "../events/slack-events";
import type { ChannelRecord, SlackPerson } from "../events/stored-slack";
import { compact, provenanceOf } from "./provenance";
import { attachmentsOf, filesOf, linksOf, mentionsOf } from "./text-signals";

export const messageSubject = (channel: string, ts: string) =>
  `slack:${channel}:${ts}`;

export const messageKey = (channel: string, ts: string) => `${channel}:${ts}`;

export const isoOf = (ts: string) => new Date(Number(ts) * 1000).toISOString();

const permalink = (channel: ChannelRecord, ts: string) =>
  `https://slack.com/app_redirect?team=${channel.teamId}&channel=${channel.id}&message_ts=${ts}`;

const isAgentMessage = (message: MessageCore) =>
  message.bot_id !== undefined ||
  message.app_id !== undefined ||
  message.subtype === "bot_message";

const actorOf = (channel: ChannelRecord, message: MessageCore) => {
  if (message.user !== undefined) {
    return `slack:user:${channel.teamId}:${message.user}`;
  }
  return message.bot_id === undefined
    ? undefined
    : `slack:bot:${channel.teamId}:${message.bot_id}`;
};

export type People = Readonly<Record<string, SlackPerson>>;

const personFields = (people: People, user: string | undefined) => {
  const person = user === undefined ? undefined : people[user];
  return { actorName: person?.name, actorImage: person?.image };
};

export const authorsOf = (message: MessageCore | undefined) =>
  [message?.user, message?.edited?.user].filter(
    (user): user is string => user !== undefined
  );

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
    channelName: channel.name,
    channelTopic: channel.topic,
    teamId: channel.teamId,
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

const base = (
  channel: ChannelRecord,
  message: MessageCore,
  occurredTs: string,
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
      actor: actorOf(channel, message),
      url: permalink(channel, message.ts),
      text: message.text === "" ? undefined : message.text,
      data,
      refs: parent === undefined ? [] : [{ to: parent, rel: "replies_to" }],
    },
  };
};

const where = (channel: ChannelRecord) =>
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
    personFields(people, message.user)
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

const fingerprint = (message: MessageCore | undefined) =>
  JSON.stringify([
    message?.text ?? "",
    message?.blocks ?? null,
    (message?.files ?? []).map((file) => file.id ?? file.name),
  ]);

export const editOf = (
  channel: ChannelRecord,
  message: MessageCore,
  previous: MessageCore | undefined,
  people: People = {}
) => {
  const editedTs = message.edited?.ts;
  if (
    editedTs === undefined ||
    fingerprint(message) === fingerprint(previous)
  ) {
    return;
  }
  const mapped = base(channel, message, editedTs, {
    editedTs,
    editor: message.edited?.user,
    previousTs: previous?.edited?.ts,
    ...personFields(people, message.edited?.user ?? message.user),
  });
  return {
    ...mapped,
    slot: `edit:${message.ts}:${editedTs}`,
    eventKey: `${messageKey(channel.id, message.ts)}:edit:${editedTs}`,
    event: {
      ...mapped.event,
      type: "slack.message.edited",
      title: `Edited message in ${where(channel)}`,
      actor:
        message.edited?.user === undefined
          ? mapped.event.actor
          : `slack:user:${channel.teamId}:${message.edited.user}`,
    },
  };
};
