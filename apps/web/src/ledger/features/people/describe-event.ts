import type { EventView } from "@/ledger/api/contract/event";
import type { SourceKind } from "@/ledger/api/contract/source";
import { channelOf } from "@/ledger/features/log/event-channel";

export interface EventDescription {
  readonly chip?: { readonly label: string; readonly pullRequest: boolean };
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

export const eventSourceKind = (event: EventView) =>
  event.type.split(".")[0] as SourceKind;

export const describeEvent = (event: EventView): EventDescription => {
  const verb = PULL_REQUEST_VERB[event.type.slice(PULL_REQUEST_PREFIX.length)];
  if (event.type.startsWith(PULL_REQUEST_PREFIX) && verb) {
    return {
      verb,
      chip: {
        label: `#${event.data?.number} ${event.title}`,
        pullRequest: true,
      },
      ticket: String(event.data?.key),
    };
  }
  if (event.type === SLACK_MESSAGE) {
    return {
      verb: "Posted in",
      chip: { label: `# ${channelOf(event) ?? ""}`, pullRequest: false },
      text: event.text,
    };
  }
  return { verb: event.title };
};
