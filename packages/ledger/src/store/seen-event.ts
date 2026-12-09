import type { EventData } from "../schema/envelope";
import { LATEST_TEXT_MAX } from "../schema/people-directory";
import type { EventBody } from "./event-body";

const SEEN_DATA_KEYS = [
  "number",
  "key",
  "channel",
  "channelName",
  "state",
  "stateType",
  "stateReason",
  "draft",
] as const;

export interface SeenEvent {
  readonly data?: EventData;
  readonly id: string;
  readonly occurredAt: Date;
  readonly text?: string;
  readonly title: string;
  readonly type: string;
}

const isScalar = (value: unknown) =>
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "boolean";

const clipped = (text: string | undefined) => {
  const characters = Array.from(text?.trim() ?? "");
  return characters.length > 0
    ? characters.slice(0, LATEST_TEXT_MAX).join("")
    : undefined;
};

const seenData = (data: EventData | undefined) => {
  const entries = SEEN_DATA_KEYS.flatMap((key) =>
    isScalar(data?.[key]) ? [[key, data?.[key]] as const] : []
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
};

export const seenEvent = (
  row: {
    readonly id: string;
    readonly occurred_at: Date;
    readonly type: string;
  },
  body: EventBody
): SeenEvent => {
  const text = clipped(body.text);
  const data = seenData(body.data);
  return {
    id: row.id,
    type: row.type,
    title: body.title,
    occurredAt: row.occurred_at,
    ...(text ? { text } : {}),
    ...(data ? { data } : {}),
  };
};
