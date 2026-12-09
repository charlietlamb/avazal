import type {
  ComposeDraft,
  ThreadDetail,
  ThreadDraft,
  ThreadMessage,
  ThreadRow,
} from "@avazal/schema/mail/ai";
import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import type { SendAccepted } from "@avazal/schema/mail/sending/outbox";
import {
  formatAddress,
  parseAddressList,
  type Recipient,
} from "@avazal/schema/mail/sending/recipient";
import {
  MailProvider,
  type PublicConversation,
} from "@avazal/schema/public/conversations";
import type { PublicMessage } from "@avazal/schema/public/messages";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";

const addresses = (header: string) =>
  parseAddressList(header).map(formatAddress);

const recipients = (list: readonly Recipient[]) => list.map(formatAddress);

export const mailConversation = (row: ThreadRow): PublicConversation => ({
  id: row.id,
  url: objectUrl(row.id as `mthr_${string}`),
  source: "gmail",
  title: row.subject,
  kind: "email",
  unread: row.unread ? 1 : 0,
  archived: false,
  lastMessageAt: row.lastMessageAt,
  provider: {
    source: "gmail",
    accountId: MailProvider.fields.accountId.make(row.accountId),
    tab: row.tab,
    from: row.from,
    fromEmail: row.fromEmail,
    snippet: row.snippet,
    messageCount: row.messageCount,
    draft: row.draft,
  },
});

export const threadMessage = (
  thread: ThreadRow,
  message: ThreadMessage
): PublicMessage => ({
  id: message.id,
  url: objectUrl(thread.id as `mthr_${string}`),
  source: "gmail",
  conversation: thread.id,
  thread: null,
  state: "sent",
  from: message.from,
  at: message.sentAt,
  markdown: message.text,
  provider: {
    source: "gmail",
    subject: thread.subject,
    to: addresses(message.to),
    cc: addresses(message.cc),
    bcc: [],
    attachments: message.attachments,
  },
});

export const draftBody = (draft: ThreadDraft) =>
  draft.editedBody ?? ("draft" in draft.status ? draft.status.draft.body : "");

export const replyDraftStub = (
  id: string,
  markdown: string
): PublicMessage => ({
  id,
  url: null,
  source: "gmail",
  conversation: null,
  thread: null,
  state: "draft",
  from: null,
  at: null,
  markdown,
});

export const replyDraft = (
  thread: Pick<ThreadRow, "id" | "subject">,
  draft: ThreadDraft
): PublicMessage => {
  const body = draftBody(draft);
  return {
    id: draft.id,
    url: objectUrl(thread.id as `mthr_${string}`),
    source: "gmail",
    conversation: thread.id,
    thread: null,
    state: "draft",
    from: null,
    at: null,
    markdown: body,
    provider: {
      source: "gmail",
      subject: thread.subject,
      to: draft.recipients.to,
      cc: draft.recipients.cc,
      bcc: [],
      attachments: draft.attachments,
      draft,
    },
  };
};

export const threadMessages = (detail: ThreadDetail) => ({
  conversation: mailConversation(detail.thread),
  messages: detail.messages.map((message) =>
    threadMessage(detail.thread, message)
  ),
  draft: detail.draft === null ? null : replyDraft(detail.thread, detail.draft),
});

export const composeDraft = (draft: ComposeDraft): PublicMessage => ({
  id: draft.id,
  url: null,
  source: "gmail",
  conversation: null,
  thread: null,
  state: "draft",
  from: draft.from,
  at: draft.updatedAt,
  markdown: draft.body,
  provider: {
    source: "gmail",
    subject: draft.subject,
    to: recipients(draft.to),
    cc: recipients(draft.cc),
    bcc: recipients(draft.bcc),
    attachments: draft.attachments,
  },
});

export const scheduledSend = (send: ScheduledSend): PublicMessage => ({
  id: send.id,
  url: null,
  source: "gmail",
  conversation: null,
  thread: null,
  state: "scheduled",
  from: null,
  at: send.sendAt,
  markdown: send.body,
  provider: {
    source: "gmail",
    subject: send.subject,
    to: recipients(send.to),
    cc: [],
    bcc: [],
    attachments: send.attachments,
  },
});

export const acceptedSend = (
  accepted: SendAccepted,
  draft: PublicMessage
): PublicMessage => ({
  ...draft,
  id: accepted.outboxId,
  state: "scheduled",
  at: accepted.sendAt,
});
