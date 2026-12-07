import type { ChannelRecord } from "../events/stored-slack";
import { compact, provenanceOf } from "./provenance";

const channelSubject = (channel: string) => `slack:channel:${channel}`;

export type ChannelChange = "renamed" | "archived" | "unarchived";

const TITLES: Record<ChannelChange, string> = {
  renamed: "Channel renamed",
  archived: "Channel archived",
  unarchived: "Channel unarchived",
};

export const channelChangeOf = (
  channel: ChannelRecord,
  change: ChannelChange,
  at: { readonly eventId: string; readonly eventTime: number },
  user: string | undefined
) => {
  const data = compact({
    channel: channel.id,
    channelName: channel.name || undefined,
    channelTopic: channel.topic || undefined,
    teamId: channel.teamId,
    author: user,
  });
  return {
    slot: `channel:${change}`,
    eventKey: `channel:${channel.id}:${change}:${at.eventId}`,
    target: channel.id,
    refTier: "asserted" as const,
    event: {
      type: `slack.channel.${change}`,
      subject: channelSubject(channel.id),
      title: `${TITLES[change]}: #${channel.name}`,
      occurredAt: new Date(at.eventTime * 1000).toISOString(),
      actor:
        user === undefined ? undefined : `slack:user:${channel.teamId}:${user}`,
      data: { ...data, provenance: provenanceOf(data, "human", false) },
    },
  };
};
