import type { Contact, Thread } from "@avazal/schema/mail";
import type { DateTime } from "effect";
import { listTime } from "@/mail/mail-time";
import { firstName } from "@/mail/message-people";
import { isDraftStale, latestInbound } from "@/mail/thread";

export const staleNote = (
  thread: Thread,
  self: Contact,
  now: DateTime.Utc
): string | null => {
  const latest = latestInbound(thread, self);
  if (!(latest && isDraftStale(thread, self))) {
    return null;
  }
  return `Written before ${firstName(latest.from)}'s ${listTime(latest.sentAt, now)} reply.`;
};

export const canUpdateDraft = (thread: Thread, self: Contact) => {
  const latest = latestInbound(thread, self);
  return Boolean(latest && thread.revision?.basedOn === latest.id);
};
