import type { EventView } from "@/ledger/api/contract/event";
import {
  type WorkState,
  workStateOf,
} from "@/ledger/components/state-icon/work-state";
import { isEmail } from "@/ledger/features/log/event-channel";

export interface EventDescription {
  readonly chip?: { readonly label: string; readonly state?: WorkState };
  readonly text?: string;
  readonly ticket?: string;
  readonly verb: string;
}

const PULL_REQUEST_PREFIX = "github.pull_request.";
const SLACK_MESSAGE = "slack.message.posted";

const PULL_REQUEST_VERB: Readonly<Record<string, string>> = {
  approved: "Approved",
  reviewed: "Reviewed",
  changes_requested: "Requested changes on",
  opened: "Opened",
  merged: "Merged",
  commented: "Commented on",
};

const shown = (value: unknown) =>
  typeof value === "number" || (typeof value === "string" && value !== "")
    ? String(value)
    : undefined;

export const describeEvent = (
  event: Pick<EventView, "data" | "text" | "title" | "type">
): EventDescription => {
  const verb = PULL_REQUEST_VERB[event.type.slice(PULL_REQUEST_PREFIX.length)];
  if (event.type.startsWith(PULL_REQUEST_PREFIX) && verb) {
    const number = shown(event.data?.number);
    const ticket = shown(event.data?.key);
    return {
      verb,
      chip: {
        label: number ? `#${number} ${event.title}` : event.title,
        state: workStateOf(event),
      },
      ...(ticket ? { ticket } : {}),
    };
  }
  if (event.type === SLACK_MESSAGE) {
    const channel = shown(event.data?.channelName);
    return {
      verb: channel ? "Posted in" : "Posted",
      ...(channel ? { chip: { label: `# ${channel}` } } : {}),
      text: event.text,
    };
  }
  if (isEmail(event)) {
    return {
      verb: "Emailed about",
      chip: { label: event.title },
      text: event.text,
    };
  }
  return { verb: event.title };
};
