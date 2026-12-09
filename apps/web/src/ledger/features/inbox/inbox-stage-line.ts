import {
  causePhrase,
  clearedPhrase,
  placeLabel,
} from "@/ledger/features/inbox/inbox-phrase";
import { channelOf } from "@/ledger/features/log/event-channel";
import { ACCOUNT_LABEL } from "@/ledger/features/people/account-label";
import { eventSource } from "@/ledger/features/timeline/timeline-event-actor";
import { relativeDayLabel } from "@/ledger/lib/format-time";
import type { InboxDetailView } from "@/ledger/queries/compose-inbox-detail";

const list = new Intl.ListFormat("en-GB", { type: "conjunction" });

const startedLine = ({ events, eventCount, thread }: InboxDetailView) => {
  const start = thread[0] ?? events[0];
  if (start === undefined) {
    return "";
  }
  const channel = channelOf(start);
  const sources = [...new Set([start, ...events].map(eventSource))].map(
    (kind) => ACCOUNT_LABEL[kind]
  );
  const where = channel === undefined ? "" : ` in # ${channel}`;
  const count = eventCount === 1 ? "1 event" : `${eventCount} events`;
  return `Started ${relativeDayLabel(start.occurredAt)}${where} · ${count} across ${list.format(sources)}`;
};

export const stageLine = (view: InboxDetailView): string => {
  const { item } = view;
  const key = item.chain?.key ?? "the chain";
  if (item.stage === "waiting") {
    return `You answered, then it waited on ${key}`;
  }
  if (item.stage === "done" && item.cause !== undefined) {
    return clearedPhrase(view);
  }
  switch (item.cause?._tag) {
    case "unlinked":
      return `No longer linked to ${item.cause.from.key}, so it needs your answer again`;
    case "resolved":
      return `${causePhrase(view)} in ${placeLabel(item)}, so it left your inbox`;
    case "finished":
    case "reopened":
      return `You answered, then it waited on ${key}`;
    default:
      return startedLine(view);
  }
};
