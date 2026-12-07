import { isRecording, type SlackChannel } from "@/ledger/api/contract/slack";

const BUSIEST = 4;

export const busiestChannels = (channels: readonly SlackChannel[]) => {
  const recording = channels.filter(isRecording);
  const picked =
    recording.length > 0
      ? recording
      : channels
          .filter(
            (channel) => !channel.shared && channel.memberCount !== undefined
          )
          .toSorted((a, b) => (b.memberCount ?? 0) - (a.memberCount ?? 0))
          .slice(0, BUSIEST);
  return picked.map(({ id }) => id);
};
