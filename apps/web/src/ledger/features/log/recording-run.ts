import type { EventView } from "@/ledger/api/contract/event";
import {
  describeEvent,
  type EventSummary,
} from "@/ledger/features/log/describe-event";

const isRecording = ({ type }: EventView) =>
  type === "avazal.source.target_added" ||
  type === "avazal.source.target_removed";

const burstKey = (event: EventView) => {
  if (!(event.actor && event.data?.target)) {
    return event.id;
  }
  return JSON.stringify([
    event.sourceId,
    event.chain?.id,
    event.actor,
    event.type,
    Math.floor(Date.parse(event.occurredAt) / 60_000),
  ]);
};

export const recordingRunKeys = (events: readonly EventView[]) => {
  const keys = new Map<string, string>();
  let previous: string | undefined;
  let anchor: string | undefined;
  for (const event of events) {
    if (!isRecording(event)) {
      previous = undefined;
      continue;
    }
    const key = burstKey(event);
    if (key !== previous || anchor === undefined) {
      anchor = `recording:${event.id}`;
    }
    keys.set(event.id, anchor);
    previous = key;
  }
  return keys;
};

export const recordingRunSummary = (
  latest: EventView,
  run: readonly EventView[]
): EventSummary | undefined => {
  if (!isRecording(latest)) {
    return;
  }
  const channels = new Set(run.map(({ data }) => data?.target)).size;
  return {
    verb: describeEvent(latest).verb,
    parts: [
      {
        kind: "word",
        text: channels === 1 ? "in 1 channel" : `in ${channels} channels`,
      },
    ],
  };
};
