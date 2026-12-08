import type {
  ThreadDetail,
  ThreadDraft,
  ThreadDraftSummary,
  ThreadMessage,
  ThreadRow,
} from "@avazal/schema/mail/ai";
import { draftSummary } from "@avazal/schema/mail/content/draft-summary";
import { MailAccountId } from "@avazal/schema/mail/events";
import {
  MailMessageWireId,
  MailThreadWireId,
} from "@avazal/schema/mail/wire-ids";

export const FIXTURE_NOW = new Date(2026, 9, 19, 10, 15);
export const ACCOUNT_ID = MailAccountId.make("macc_charlie");
export const OWNER = "Charlie Lamb <charlie@avazal.com>";

export const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 9, day, hour, minute);

const ANGLE_EMAIL = /<([^>]+)>/;

const emailOf = (address: string) => ANGLE_EMAIL.exec(address)?.[1] ?? address;

interface MessageInput {
  readonly cc?: string;
  readonly from: string;
  readonly sentAt: Date;
  readonly text: string;
  readonly to: string;
}

export const message = (
  id: string,
  { from, to, cc = "", sentAt, text }: MessageInput
): ThreadMessage => ({
  id: MailMessageWireId.make(id),
  from,
  fromEmail: emailOf(from),
  to,
  cc,
  sentAt,
  text,
  html: null,
  fromOwner: from === OWNER,
  attachments: [],
});

export const draftSummaryField = (
  draft: ThreadDraft | null
): { readonly draft?: ThreadDraftSummary } => {
  const summary =
    draft === null
      ? undefined
      : draftSummary(draft.id, draft.status, draft.editedBody);
  return summary === undefined ? {} : { draft: summary };
};

interface ThreadInput {
  readonly draft?: ThreadDraft | null;
  readonly from: string;
  readonly messages: readonly ThreadMessage[];
  readonly subject: string;
  readonly tab: ThreadRow["tab"];
  readonly unread?: boolean;
}

const snippetOf = (messages: readonly ThreadMessage[]) =>
  (messages.at(-1)?.text ?? "").split("\n")[0]?.slice(0, 120) ?? "";

export const thread = (
  id: string,
  { draft = null, from, messages, subject, tab, unread = false }: ThreadInput
): ThreadDetail => ({
  thread: {
    id: MailThreadWireId.make(id),
    accountId: ACCOUNT_ID,
    subject,
    snippet: snippetOf(messages),
    from,
    fromEmail: emailOf(from),
    unread,
    lastMessageAt: messages.at(-1)?.sentAt ?? FIXTURE_NOW,
    messageCount: messages.length,
    tab,
    ...draftSummaryField(draft),
  },
  messages,
  draft,
});
