import type {
  MessagePage,
  ThreadPage,
  UploadedFile,
} from "@avazal/schema/chat-api";
import { type ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import type { ChatFile, ChatMessage } from "@avazal/schema/chat-message";
import type { RichText } from "@avazal/schema/chat-rich-text";

type OutboxStatus =
  | { readonly _tag: "Sending" }
  | { readonly _tag: "Waiting" }
  | { readonly _tag: "Failed"; readonly reason: string };

export interface OutgoingMessage {
  readonly broadcast: boolean;
  readonly content: RichText;
  readonly conversationId: ConversationId;
  readonly files: readonly UploadedFile[];
  readonly threadRootId: ExternalId | null;
}

export interface OutboxEntry extends OutgoingMessage {
  readonly createdAt: Date;
  readonly id: ExternalId;
  readonly status: OutboxStatus;
}

export interface Outbox {
  readonly add: (entry: OutboxEntry) => void;
  readonly entries: () => readonly OutboxEntry[];
  readonly remove: (id: ExternalId) => void;
  readonly setStatus: (id: ExternalId, status: OutboxStatus) => void;
  readonly subscribe: (listener: () => void) => () => void;
}

const PENDING_PREFIX = "pending:";

export const pendingId = (uuid: string) =>
  ExternalId.make(`${PENDING_PREFIX}${uuid}`);

const settledRows = new Map<ExternalId, ExternalId>();
const settledEntries = new Set<ExternalId>();

export const settle = (entryId: ExternalId, messageId: ExternalId) => {
  settledRows.set(messageId, entryId);
  settledEntries.add(entryId);
};

const isSettled = (entryId: ExternalId) => settledEntries.has(entryId);

export const rowKey = (messageId: ExternalId): string =>
  settledRows.get(messageId) ?? messageId;

export const createOutbox = (seed: readonly OutboxEntry[] = []): Outbox => {
  let current = seed;
  const listeners = new Set<() => void>();
  const commit = (next: readonly OutboxEntry[]) => {
    current = next;
    for (const listener of listeners) {
      listener();
    }
  };
  return {
    entries: () => current,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    add: (entry) => commit([...current, entry]),
    remove: (id) => commit(current.filter((entry) => entry.id !== id)),
    setStatus: (id, status) =>
      commit(
        current.map((entry) => (entry.id === id ? { ...entry, status } : entry))
      ),
  };
};

export const streamEntries = (
  entries: readonly OutboxEntry[],
  conversationId: ConversationId
) =>
  entries.filter(
    (entry) =>
      !isSettled(entry.id) &&
      entry.conversationId === conversationId &&
      (entry.threadRootId === null || entry.broadcast)
  );

export const threadEntries = (
  entries: readonly OutboxEntry[],
  conversationId: ConversationId,
  rootId: ExternalId
) =>
  entries.filter(
    (entry) =>
      !isSettled(entry.id) &&
      entry.conversationId === conversationId &&
      entry.threadRootId === rootId
  );

const pendingFile = (file: UploadedFile): ChatFile => ({
  id: file.fileId,
  name: file.name,
  title: null,
  mimeType: file.mimeType,
  fileType: null,
  mode: "hosted",
  size: file.size,
  imageSize: null,
  access: "ok",
  deletedAt: null,
});

export const pendingMessage = (
  entry: OutboxEntry,
  me: ExternalId | null
): ChatMessage => ({
  conversationId: entry.conversationId,
  id: entry.id,
  sentAt: entry.createdAt,
  author: me === null ? { _tag: "Unknown" } : { _tag: "Member", memberId: me },
  kind: "message",
  system: null,
  content: entry.content,
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: entry.files.map(pendingFile),
  reactions: [],
  pinned: false,
  deletedAt: null,
});

const appended = (
  messages: readonly ChatMessage[],
  message: ChatMessage
): readonly ChatMessage[] =>
  messages.some((existing) => existing.id === message.id)
    ? messages
    : [...messages, message].toSorted(
        (left, right) => left.sentAt.getTime() - right.sentAt.getTime()
      );

export const withStreamMessage = (
  page: MessagePage,
  message: ChatMessage
): MessagePage => ({ ...page, messages: appended(page.messages, message) });

export const withReply = (
  page: ThreadPage,
  message: ChatMessage
): ThreadPage =>
  page.root.id === message.id
    ? page
    : { ...page, replies: appended(page.replies, message) };
