import type {
  ThreadDetail,
  ThreadMessage,
  ThreadRow,
} from "@avazal/schema/mail/ai";
import { MailMessageWireId } from "@avazal/schema/mail/wire-ids";

const placeholderMessage =
  (row: ThreadRow) =>
  (index: number): ThreadMessage => ({
    id: MailMessageWireId.make(`placeholder-${index}`),
    from: row.from,
    fromEmail: row.fromEmail,
    to: "placeholder@avazal.test",
    cc: "",
    sentAt: row.lastMessageAt,
    text: row.snippet || row.subject,
    html: null,
    fromOwner: false,
    attachments: [],
  });

export const seedDetail = (row: ThreadRow): ThreadDetail => ({
  thread: row,
  messages: Array.from({ length: Math.max(row.messageCount, 1) }, (_, index) =>
    placeholderMessage(row)(index)
  ),
  draft: null,
});
