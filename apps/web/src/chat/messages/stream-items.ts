import type { ReadCursor } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { dayKey, dayLabel } from "@avazal/ui/lib/time/time-label";
import { rowKey } from "@/chat/composer/outbox/outbox";
import { isAfterReadCursor } from "@/chat/messages/message-order";

export type StreamItem =
  | { readonly kind: "day"; readonly key: string; readonly label: string }
  | { readonly kind: "new"; readonly key: string; readonly read: boolean }
  | {
      readonly kind: "message";
      readonly grouped: boolean;
      readonly key: string;
      readonly message: ChatMessage;
    }
  | {
      readonly kind: "members";
      readonly key: string;
      readonly messages: readonly ChatMessage[];
    };

const GROUP_WINDOW_MS = 5 * 60_000;
const GROUPABLE: ReadonlySet<ChatMessage["kind"]> = new Set([
  "message",
  "me",
  "app",
]);

const speakerKey = (message: ChatMessage) => {
  switch (message.author._tag) {
    case "Member":
      return `member:${message.author.memberId}`;
    case "App":
      return `app:${message.author.appId}:${message.author.name}`;
    default:
      return null;
  }
};

export const followsUp = (previous: ChatMessage | null, message: ChatMessage) =>
  previous !== null &&
  previous.deletedAt === null &&
  message.deletedAt === null &&
  GROUPABLE.has(previous.kind) &&
  GROUPABLE.has(message.kind) &&
  (previous.thread?.replyCount ?? 0) === 0 &&
  message.thread?.broadcast !== true &&
  !message.attachments.some(
    (attachment) => attachment._tag === "ProviderBlocks"
  ) &&
  speakerKey(message) !== null &&
  speakerKey(message) === speakerKey(previous) &&
  message.sentAt.getTime() - previous.sentAt.getTime() <= GROUP_WINDOW_MS;

const authorId = (message: ChatMessage) =>
  message.author._tag === "Member" ? message.author.memberId : null;

export const isUnreadFor =
  (cursor: ReadCursor, me: ExternalId | null) => (message: ChatMessage) =>
    isAfterReadCursor(message, cursor) &&
    authorId(message) !== me &&
    message.kind !== "system" &&
    message.deletedAt === null;

const firstUnread = (
  messages: readonly ChatMessage[],
  cursor: ReadCursor | null,
  me: ExternalId | null
) => (cursor === null ? undefined : messages.find(isUnreadFor(cursor, me))?.id);

const isMembership = (message: ChatMessage) =>
  message.kind === "system" &&
  message.deletedAt === null &&
  (message.system?._tag === "joined" || message.system?._tag === "left");

const isBlankSystem = (message: ChatMessage) =>
  message.kind === "system" &&
  (message.system === null || message.system._tag === "unknown") &&
  plainText(message.content).trim() === "";

const foldMembership = (items: readonly StreamItem[]): readonly StreamItem[] =>
  items.reduce<StreamItem[]>((folded, item) => {
    if (item.kind !== "message" || !isMembership(item.message)) {
      folded.push(item);
      return folded;
    }
    const last = folded.at(-1);
    if (last?.kind === "members") {
      folded[folded.length - 1] = {
        ...last,
        messages: [...last.messages, item.message],
      };
      return folded;
    }
    folded.push({
      kind: "members",
      key: `members:${item.key}`,
      messages: [item.message],
    });
    return folded;
  }, []);

export const streamItems = (
  messages: readonly ChatMessage[],
  cursor: ReadCursor | null,
  me: ExternalId | null,
  now: Date,
  timeZone?: string
): readonly StreamItem[] => {
  const unreadId = firstUnread(messages, cursor, me);
  let day: string | null = null;
  let previous: ChatMessage | null = null;
  const items = messages.flatMap((message): readonly StreamItem[] => {
    if (isBlankSystem(message)) {
      return [];
    }
    const key = dayKey(message.sentAt, timeZone);
    const divider: readonly StreamItem[] =
      key === day
        ? []
        : [
            {
              kind: "day",
              key: `day:${key}`,
              label: dayLabel(message.sentAt, now, timeZone),
            },
          ];
    day = key;
    const line: readonly StreamItem[] =
      message.id === unreadId ? [{ kind: "new", key: "new", read: false }] : [];
    const grouped =
      divider.length === 0 && line.length === 0 && followsUp(previous, message);
    previous = message;
    return [
      ...divider,
      ...line,
      { kind: "message", grouped, key: rowKey(message.id), message },
    ];
  });
  return foldMembership(items);
};

/* Older pages can continue the oldest loaded day, so its divider waits for that day's start; a divider that slides up as pages arrive would anchor the scroll position to the top of the list. */
export const withoutOpenDay = (
  items: readonly StreamItem[],
  hasOlder: boolean
): readonly StreamItem[] =>
  hasOlder && items[0]?.kind === "day" ? items.slice(1) : items;

const regroup = (
  previous: StreamItem | undefined,
  item: StreamItem
): StreamItem =>
  item.kind === "message" && previous?.kind === "message"
    ? { ...item, grouped: followsUp(previous.message, item.message) }
    : item;

export const dropNewLine = (
  items: readonly StreamItem[]
): readonly StreamItem[] => {
  const line = items.findIndex((item) => item.kind === "new");
  const next = items[line + 1];
  if (line === -1 || next === undefined) {
    return items.filter((item) => item.kind !== "new");
  }
  return [
    ...items.slice(0, line),
    regroup(items[line - 1], next),
    ...items.slice(line + 2),
  ];
};

export const newLineKey = (items: readonly StreamItem[]) => {
  const line = items.findIndex((item) => item.kind === "new");
  return line === -1 ? null : (items[line + 1]?.key ?? null);
};

export const keepLine = (
  items: readonly StreamItem[],
  before: string,
  read: boolean
): readonly StreamItem[] => {
  const rest = dropNewLine(items);
  const at = rest.findIndex((item) => item.key === before);
  const next = rest[at];
  if (next === undefined) {
    return items;
  }
  return [
    ...rest.slice(0, at),
    { kind: "new", key: "new", read },
    next.kind === "message" ? { ...next, grouped: false } : next,
    ...rest.slice(at + 1),
  ];
};
