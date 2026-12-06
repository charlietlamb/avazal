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

export type People = Readonly<Record<string, SlackPerson>>;

interface Author {
  readonly people: People;
  readonly user: string | undefined;
}

const isAgentMessage = (message: MessageCore, { people, user }: Author) => {
  const bot = user === undefined ? undefined : people[user]?.bot;
  if (message.subtype === "bot_message" || bot === true) {
    return true;
  }
  const viaApp = message.bot_id !== undefined || message.app_id !== undefined;
  return viaApp && bot !== false;
};

const actorOf = (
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
  author: Author,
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
      isAgentMessage(message, author) ? "agent" : "human",
      (message.text ?? "") !== ""
    ),
  };
};

const base = (
  channel: ChannelRecord,
  message: MessageCore,
  occurredTs: string,
  author: Author,
  extra: Record<string, unknown>
) => {
  const data = dataOf(channel, message, author, extra);
  const parent = parentOf(channel, message);
  return {
    refTier: "verified" as const,
    target: channel.id,
    event: {
      subject: messageSubject(channel.id, message.ts),
      occurredAt: isoOf(occurredTs),
      actor: actorOf(channel, author.people, author.user, message.bot_id),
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
    { people, user: message.user },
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
  const editor = message.edited?.user ?? message.user;
  const mapped = base(
    channel,
    message,
    editedTs,
    { people, user: editor },
    {
      editedTs,
      editor: message.edited?.user,
      previousTs: previous?.edited?.ts,
      ...personFields(people, editor),
    }
  );
  return {
    ...mapped,
    slot: `edit:${message.ts}:${editedTs}`,
    eventKey: `${messageKey(channel.id, message.ts)}:edit:${editedTs}`,
    event: {
      ...mapped.event,
      type: "slack.message.edited",
      title: `Edited message in ${where(channel)}`,
    },
  };
};
