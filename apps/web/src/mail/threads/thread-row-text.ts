import type { ThreadRow } from "@avazal/schema/mail/ai";
import { senderName } from "@/mail/compose/recipients/addresses";

export const displaySubject = (subject: string) =>
  subject.trim() || "(no subject)";

export const threadSender = (thread: ThreadRow) =>
  senderName(thread.from, thread.fromEmail);

export const toSender = (thread: ThreadRow) => `To ${threadSender(thread)}`;

export const threadSubject = (thread: ThreadRow) =>
  displaySubject(thread.subject);
