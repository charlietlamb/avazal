import type {
  ThreadDetail,
  ThreadMessage,
  ThreadRow,
} from "@avazal/schema/mail-ai";

const placeholderMessage =
  (row: ThreadRow) =>
  (index: number): ThreadMessage => ({
    id: `placeholder-${index}`,
    from: row.from,
    fromEmail: row.fromEmail,
    to: "placeholder@avazal.test",
    cc: "",
    sentAt: row.lastMessageAt,
    text: row.snippet || row.subject,
    html: null,
    fromOwner: false,
    deliveryFailures: [],
    attachments: [],
  });

export const seedDetail = (row: ThreadRow): ThreadDetail => ({
  thread: row,
  sender: { email: row.fromEmail, override: null, labelOverrides: [] },
  messages: Array.from({ length: Math.max(row.messageCount, 1) }, (_, index) =>
    placeholderMessage(row)(index)
  ),
  draft: null,
});
