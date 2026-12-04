import type { SlackAuthor } from "./hard-roster";
import type { Channel } from "./hard-world";
import type { Writer } from "./hard-writer";

export interface SlackFile {
  readonly mimetype: string;
  readonly name: string;
  readonly title: string;
}

export interface SlackPlace {
  readonly channel: Channel;
  readonly team: string;
}

export interface SlackPost {
  readonly at: number;
  readonly author: SlackAuthor;
  readonly files?: readonly SlackFile[];
  readonly kind: string;
  readonly rootTs?: string;
  readonly seq: number;
  readonly text: string;
}

export const slackTs = (at: number, seq: number) =>
  `${Math.floor(at / 1000)}.${seq.toString().padStart(6, "0")}`;

export const slackSubject = ({ team, channel }: SlackPlace, ts: string) =>
  `slack:${team}/${channel.id}/${ts}`;

export const postSlack = (
  write: Writer,
  place: SlackPlace,
  { at, author, files, kind, rootTs, seq, text }: SlackPost
) => {
  const ts = slackTs(at, seq);
  return write(kind, "slack", at, {
    type: rootTs ? "slack.message.replied" : "slack.message.posted",
    subject: slackSubject(place, ts),
    actor: author.actor,
    title: `#${place.channel.name} · ${rootTs ? "thread reply" : "message"}`,
    text,
    data: {
      channel: place.channel.name,
      channelId: place.channel.id,
      ts,
      ...(rootTs ? { threadTs: rootTs } : {}),
      displayName: author.displayName,
      ...(files ? { files } : {}),
    },
  });
};

export const videoFile = (title: string, stamp: string): SlackFile => ({
  name: `Screen Recording ${stamp}.mov`,
  title,
  mimetype: "video/quicktime",
});
