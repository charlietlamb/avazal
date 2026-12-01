import type { AgentPick } from "@avazal/schema/agents/runs/run";
import type { MessagePage, ThreadPage } from "@avazal/schema/chat/api/read";
import {
  type ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import {
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import type { UploadedFile } from "@avazal/schema/chat/messages/uploaded-file";
import { blankMessage, hostedFile } from "@/chat/messages/blank-message";
import { replaceById } from "@/lib/replace-by-id";
import { createListeners } from "@/lib/storage/external-store";

export type OutboxStatus =
  | { readonly _tag: "Sending" }
  | { readonly _tag: "Delivered" }
  | { readonly _tag: "Waiting"; readonly since: Date }
  | { readonly _tag: "Failed"; readonly reason: string }
  | { readonly _tag: "Reconnect"; readonly reason: string }
  | { readonly _tag: "Unconfirmed" }
  | { readonly _tag: "Unsynced" };

export interface OutgoingMessage {
  readonly broadcast: boolean;
  readonly content: RichText;
  readonly conversationId: ConversationId;
  readonly files: readonly UploadedFile[];
  readonly run?: AgentPick;
  readonly threadRootId: ExternalId | null;
}

export interface OutboxEntry extends OutgoingMessage {
  readonly createdAt: Date;
  readonly id: ExternalId;
  readonly seenMessageIds?: readonly ExternalId[];
  readonly status: OutboxStatus;
  readonly workspaceId: ChatWorkspaceId;
}

export interface Outbox {
  readonly add: (entry: OutboxEntry) => void;
  readonly entries: () => readonly OutboxEntry[];
  readonly remove: (id: ExternalId) => void;
  readonly setStatus: (id: ExternalId, status: OutboxStatus) => void;
  readonly subscribe: (listener: () => void) => () => void;
}

const PENDING_PREFIX = "pending:";
const LANDED_CLOCK_SKEW_MS = 120_000;
const WHITESPACE = /\s+/g;

export const pendingId = (uuid: string) =>
  ExternalId.make(`${PENDING_PREFIX}${uuid}`);

export const isPendingId = (id: string) => id.startsWith(PENDING_PREFIX);

const settledRows = new Map<ExternalId, ExternalId>();
const settledEntries = new Set<ExternalId>();

const SETTLED_LIMIT = 500;

const keepNewest = <K>(collection: Map<K, unknown> | Set<K>) => {
  for (const key of collection.keys()) {
    if (collection.size <= SETTLED_LIMIT) {
      return;
    }
    collection.delete(key);
  }
};

export const settle = (entryId: ExternalId, messageId: ExternalId) => {
  settledRows.set(messageId, entryId);
  settledEntries.add(entryId);
  keepNewest(settledRows);
  keepNewest(settledEntries);
};

const isSettled = (entryId: ExternalId) => settledEntries.has(entryId);

export const rowKey = (messageId: ExternalId): string =>
  settledRows.get(messageId) ?? messageId;

export const createOutbox = (seed: readonly OutboxEntry[] = []): Outbox => {
  let current = seed;
  const { notify, subscribe } = createListeners();
  const commit = (next: readonly OutboxEntry[]) => {
    current = next;
    notify();
  };
  return {
    entries: () => current,
    subscribe,
    add: (entry) => commit([...current, entry]),
    remove: (id) => commit(current.filter((entry) => entry.id !== id)),
    setStatus: (id, status) =>
      commit(replaceById(current, id, (entry) => ({ ...entry, status }))),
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

const comparableText = (content: RichText) =>
  plainText(content).replace(WHITESPACE, " ").trim();

const isOwnSyncedCopy = (
  entry: OutboxEntry,
  message: ChatMessage,
  me: ExternalId
) =>
  message.conversationId === entry.conversationId &&
  !entry.seenMessageIds?.includes(message.id) &&
  (entry.threadRootId === null
    ? message.thread === null || message.thread.rootId === message.id
    : message.thread?.rootId === entry.threadRootId) &&
  message.author._tag === "Member" &&
  message.author.memberId === me &&
  !isPendingId(message.id) &&
  !settledRows.has(message.id) &&
  message.sentAt.getTime() >=
    entry.createdAt.getTime() - LANDED_CLOCK_SKEW_MS &&
  message.files.length === entry.files.length &&
  entry.files.every((file) =>
    message.files.some((copy) => copy.id === file.fileId)
  ) &&
  comparableText(message.content) === comparableText(entry.content);

export const landedCopy = (
  entry: OutboxEntry,
  messages: readonly ChatMessage[],
  me: ExternalId | null
) =>
  me === null
    ? undefined
    : messages.find((message) => isOwnSyncedCopy(entry, message, me));

export const hasLanded = (
  entry: OutboxEntry,
  messages: readonly ChatMessage[],
  me: ExternalId | null
) => landedCopy(entry, messages, me) !== undefined;

export const MAYBE_DELIVERED: ReadonlySet<OutboxStatus["_tag"]> = new Set([
  "Unconfirmed",
  "Unsynced",
]);

const AWAITING_COPY: ReadonlySet<OutboxStatus["_tag"]> = new Set([
  ...MAYBE_DELIVERED,
  "Sending",
  "Delivered",
]);

export const unlanded = (
  entries: readonly OutboxEntry[],
  messages: readonly ChatMessage[],
  me: ExternalId | null
) =>
  entries.filter(
    (entry) =>
      !(AWAITING_COPY.has(entry.status._tag) && hasLanded(entry, messages, me))
  );

const pendingFile = (file: UploadedFile): ChatFile =>
  hostedFile({
    id: file.fileId,
    name: file.name,
    mimeType: file.mimeType,
    size: file.size,
  });

export const pendingMessage = (
  entry: OutboxEntry,
  me: ExternalId | null
): ChatMessage =>
  blankMessage({
    conversationId: entry.conversationId,
    id: entry.id,
    sentAt: entry.createdAt,
    author:
      me === null ? { _tag: "Unknown" } : { _tag: "Member", memberId: me },
    content: entry.content,
    files: entry.files.map(pendingFile),
  });

const sentAfter = (message: ChatMessage, at: number) =>
  message.sentAt.getTime() > at;

const appended = (
  messages: readonly ChatMessage[],
  message: ChatMessage
): readonly ChatMessage[] => {
  if (messages.some((existing) => existing.id === message.id)) {
    return messages;
  }
  const at = message.sentAt.getTime();
  let index = messages.length;
  while (index > 0 && sentAfter(messages[index - 1] as ChatMessage, at)) {
    index -= 1;
  }
  return messages.toSpliced(index, 0, message);
};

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
