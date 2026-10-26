import {
  CAPTURED_HEADERS,
  type Folder,
  type ProviderMessage,
  type SemanticOp,
} from "@avazal/mail/mail-provider";
import { snippetText } from "./mail-text";
import type { Message } from "./wire";

const FOLDER_LABELS: readonly (readonly [string, Folder])[] = [
  ["TRASH", "trash"],
  ["SPAM", "spam"],
  ["DRAFT", "drafts"],
  ["INBOX", "inbox"],
  ["SENT", "sent"],
];

export const OP_LABELS: Record<
  SemanticOp,
  {
    readonly addLabelIds: readonly string[];
    readonly removeLabelIds: readonly string[];
  }
> = {
  markRead: { addLabelIds: [], removeLabelIds: ["UNREAD"] },
  markUnread: { addLabelIds: ["UNREAD"], removeLabelIds: [] },
  star: { addLabelIds: ["STARRED"], removeLabelIds: [] },
  unstar: { addLabelIds: [], removeLabelIds: ["STARRED"] },
  archive: { addLabelIds: [], removeLabelIds: ["INBOX"] },
  unarchive: { addLabelIds: ["INBOX"], removeLabelIds: [] },
  notSpam: { addLabelIds: ["INBOX"], removeLabelIds: ["SPAM"] },
  trash: { addLabelIds: ["TRASH"], removeLabelIds: ["INBOX"] },
};

export const folderLabel = (folder: Folder) =>
  FOLDER_LABELS.find(([, candidate]) => candidate === folder)?.[0];

const folderOf = (labelIds: readonly string[]): Folder =>
  FOLDER_LABELS.find(([label]) => labelIds.includes(label))?.[1] ?? "archive";

const header = (message: Message, name: string) =>
  message.payload.headers?.find(
    (candidate) => candidate.name.toLowerCase() === name
  )?.value ?? "";

const CAPTURED = new Set<string>(CAPTURED_HEADERS);

const capturedHeaders = (message: Message) =>
  Object.fromEntries(
    (message.payload.headers ?? [])
      .map(({ name, value }) => [name.toLowerCase(), value] as const)
      .filter(([name]) => CAPTURED.has(name))
  );

export const toProviderMessage = (message: Message): ProviderMessage => ({
  providerMessageId: message.id,
  providerThreadId: message.threadId,
  from: header(message, "from"),
  to: header(message, "to"),
  cc: header(message, "cc"),
  headers: capturedHeaders(message),
  labelIds: message.labelIds,
  subject: header(message, "subject"),
  snippet: snippetText(message.snippet),
  internalDate: new Date(message.internalDate),
  folder: folderOf(message.labelIds),
  unread: message.labelIds.includes("UNREAD"),
  starred: message.labelIds.includes("STARRED"),
});
