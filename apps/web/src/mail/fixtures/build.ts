import type { Contact, Message, Thread } from "@avazal/schema/mail";

export type ContactData = typeof Contact.Encoded;
type MessageData = typeof Message.Encoded;
export type ThreadData = typeof Thread.Encoded;

export const contact = (name: string, email: string): ContactData => ({
  name,
  email,
});

interface MessageInput {
  readonly attachments?: MessageData["attachments"];
  readonly body: readonly string[];
  readonly cc?: readonly ContactData[];
  readonly forwarded?: MessageData["forwarded"];
  readonly from: ContactData;
  readonly id: string;
  readonly quoted?: readonly string[];
  readonly read?: boolean;
  readonly sentAt: string;
  readonly signature?: string;
  readonly snippet?: string;
  readonly threadId: string;
  readonly to: readonly ContactData[];
}

export const message = ({
  snippet,
  read = true,
  cc = [],
  attachments = [],
  ...input
}: MessageInput): MessageData => ({
  ...input,
  cc,
  attachments,
  read,
  snippet: snippet ?? input.body[0] ?? "",
});

export const INBOX = { _tag: "inbox" } as const;

export const EDITING = { _tag: "editing" } as const;
