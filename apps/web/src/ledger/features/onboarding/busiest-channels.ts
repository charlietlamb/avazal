import type { Target } from "@/ledger/api/contract/source";

const BUSIEST = 4;

export const busiestChannels = (channels: readonly Target[]) => {
  const recording = channels.filter(({ recorded }) => recorded);
  const picked =
    recording.length > 0
      ? recording
      : channels
          .filter(
            (channel) => !channel.restricted && channel.members !== undefined
          )
          .toSorted((a, b) => (b.members ?? 0) - (a.members ?? 0))
          .slice(0, BUSIEST);
  return picked.map(({ id }) => id);
};
