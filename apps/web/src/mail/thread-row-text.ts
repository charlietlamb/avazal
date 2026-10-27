import type { ThreadRow } from "@avazal/schema/mail-ai";
import { senderName } from "@/mail/addresses";

export const threadSender = (thread: ThreadRow) =>
  senderName(thread.from, thread.fromEmail);

export const toSender = (thread: ThreadRow) => `To ${threadSender(thread)}`;

export const threadSubject = (thread: ThreadRow) =>
  thread.subject || "(no subject)";

export const threadPreview = (thread: ThreadRow) =>
  thread.waiting ? `You: ${thread.snippet}` : thread.snippet;
