import type { Contact, Thread } from "@avazal/schema/mail";
import type { DateTime } from "effect";
import { daysBetween, listTime, weekday, weekdayClock } from "@/mail/mail-time";
import { isSelf, latestInbound, latestMessage } from "@/mail/thread";

export interface ThreadSummary {
  readonly meta: string;
  readonly name: string;
  readonly snippet: string;
  readonly subject: string;
  readonly time: string;
  readonly unread: boolean;
}

const counterpart = (thread: Thread, self: Contact) =>
  thread.participants.find((contact) => !isSelf(self, contact));

const timeLabel = (thread: Thread, now: DateTime.Utc) => {
  const since = thread.triage === "waiting" ? thread.waiting?.since : undefined;
  if (since) {
    return `${daysBetween(since, now)}d`;
  }
  const latest = latestMessage(thread);
  return latest ? listTime(latest.sentAt, now) : "";
};

export const summarize = (
  thread: Thread,
  self: Contact,
  now: DateTime.Utc
): ThreadSummary => {
  const inbound = latestInbound(thread, self);
  const other = counterpart(thread, self);
  const waiting = thread.triage === "waiting";
  const person = waiting ? other : (inbound?.from ?? other);
  const name = person?.name ?? self.name;
  const followUp = thread.followUp;
  return {
    name,
    subject: thread.subject,
    time: timeLabel(thread, now),
    snippet: followUp
      ? `Nudge ${weekdayClock(followUp.sendAt)}`
      : (latestMessage(thread)?.snippet ?? ""),
    unread: thread.messages.some(
      (message) => !(message.read || isSelf(self, message.from))
    ),
    meta: followUp ? `${name} · reminder ${weekday(followUp.sendAt)}` : name,
  };
};
