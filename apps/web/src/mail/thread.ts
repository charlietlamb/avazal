import type {
  Contact,
  Draft,
  Message,
  MessageId,
  Thread,
  ThreadId,
} from "@avazal/schema/mail";
import type { DateTime } from "effect";

export const isSelf = (self: Contact, contact: Contact) =>
  contact.email === self.email;

export const latestMessage = (thread: Thread): Message | undefined =>
  thread.messages.at(-1);

export const latestInbound = (
  thread: Thread,
  self: Contact
): Message | undefined =>
  thread.messages.findLast((message) => !isSelf(self, message.from));

export const isDraftStale = (thread: Thread, self: Contact) => {
  const basedOn = thread.draft?.basedOn;
  const latest = latestInbound(thread, self);
  return Boolean(basedOn && latest && latest.id !== basedOn);
};

const PARAGRAPH_BREAK = /\n{2,}/;

const paragraphs = (body: string) =>
  body
    .split(PARAGRAPH_BREAK)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);

export const outgoingMessage = ({
  draft,
  self,
  id,
  threadId,
  at,
}: {
  readonly draft: Pick<Draft, "to" | "cc" | "body">;
  readonly self: Contact;
  readonly id: MessageId;
  readonly threadId: ThreadId;
  readonly at: DateTime.Utc;
}): Message => {
  const body = paragraphs(draft.body);
  return {
    id,
    threadId,
    from: self,
    to: draft.to,
    cc: draft.cc,
    sentAt: at,
    snippet: body[0] ?? "",
    body,
    attachments: [],
    read: true,
  };
};
