import type { Contact, Thread } from "@avazal/schema/mail";
import { isSelf } from "@/mail/thread";

export const pluralDays = (days: number) =>
  days === 1 ? "1 day" : `${days} days`;

export const counterpart = (thread: Thread, self: Contact) =>
  thread.participants.find((participant) => !isSelf(self, participant));

export const firstName = (contact: Contact | undefined) =>
  contact?.name.split(" ")[0] ?? "them";
