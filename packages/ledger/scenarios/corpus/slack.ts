import { deliver } from "./delivery";

const team = "T08ORCHIDL";
const timestamp = (occurredAt: string) =>
  `${Date.parse(occurredAt) / 1000}.000100`;

export const thread = (channel: string, occurredAt: string) => {
  const root = timestamp(occurredAt);
  return {
    subject: `slack:${team}/${channel}/${root}`,
    channel,
    root,
  };
};

type Thread = ReturnType<typeof thread>;

interface Message {
  readonly displayName?: string;
  readonly occurredAt: string;
  readonly text: string;
  readonly title: string;
  readonly user?: string;
  readonly videoCaption?: string;
}

export const slackMessage = (
  id: string,
  channelThread: Thread,
  {
    occurredAt,
    title,
    text,
    user = "U08REVIEW0",
    displayName,
    videoCaption,
  }: Message
) => {
  const ts = timestamp(occurredAt);
  const isReply = ts !== channelThread.root;
  const files = videoCaption
    ? [
        {
          id: "F08WALKTHROUGH",
          name: "walkthrough.mp4",
          title: videoCaption,
          mimetype: "video/mp4",
        },
      ]
    : undefined;
  return deliver(
    id,
    "slack",
    {
      type: isReply ? "slack.message.replied" : "slack.message.posted",
      subject: channelThread.subject,
      occurredAt,
      actor: `slack:user:${user}`,
      title,
      text,
      data: {
        channel: channelThread.channel,
        ts,
        ...(isReply ? { thread_ts: channelThread.root } : {}),
        ...(displayName ? { displayName } : {}),
        ...(files ? { files } : {}),
      },
    },
    {
      event: "message",
      payload: {
        type: "event_callback",
        team_id: team,
        event_id: `Ev${ts.replace(".", "")}`,
        event_time: Math.floor(Number(ts)),
        event: {
          type: "message",
          channel: channelThread.channel,
          user,
          ts,
          text,
          ...(isReply ? { thread_ts: channelThread.root } : {}),
          ...(displayName
            ? { user_profile: { display_name: displayName } }
            : {}),
          ...(files ? { subtype: "file_share", files } : {}),
        },
      },
    }
  );
};
