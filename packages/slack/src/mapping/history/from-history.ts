import type { ChatChange, IncomingMessage } from "@avazal/chat/domain/changes";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { MessageFields } from "@avazal/schema/chat/messages/message";
import type { SlackFile } from "../../schemas/messages/file";
import type { SlackMessage } from "../../schemas/messages/message";
import { toId, toIds } from "../ids";
import { sharedFiles } from "../messages/attachments";
import { messageAuthor } from "../messages/author";
import { fileUpserted } from "../messages/files";
import { messageContent } from "../messages/message-content";
import { readSubtype } from "../messages/subtypes";
import { isTs, tsToDate } from "../ts";
import { messageThread } from "./thread";

const uniqueFiles = (
  files: readonly SlackFile[]
): readonly [ExternalId, SlackFile][] => {
  const byId = new Map<ExternalId, SlackFile>();
  for (const file of files) {
    const id = toId(file.id);
    if (id !== null && !byId.has(id)) {
      byId.set(id, file);
    }
  }
  return [...byId];
};

export type PinKnowledge = "complete" | "partial";

const pinnedOf = (message: SlackMessage, pins: PinKnowledge) => {
  if ((message.pinned_to ?? []).length > 0) {
    return { pinned: true };
  }
  return pins === "complete" ? { pinned: false } : {};
};

export const messageFields = (
  id: ExternalId,
  message: SlackMessage
): MessageFields => {
  const author = messageAuthor(message);
  const meaning = readSubtype(message);
  const edited = message.edited;
  return {
    id,
    ...(message.client_msg_id === undefined
      ? {}
      : { clientMessageId: message.client_msg_id }),
    sentAt: tsToDate(id),
    author,
    kind:
      author._tag === "App" && meaning.kind === "message"
        ? "app"
        : meaning.kind,
    system: meaning.system,
    ...messageContent(message),
    thread: messageThread(message),
    editedAt:
      edited === undefined || !isTs(edited.ts) ? null : tsToDate(edited.ts),
    restricted: meaning.restricted,
  };
};

const incomingMessage = (
  id: ExternalId,
  message: SlackMessage,
  fileIds: readonly ExternalId[],
  pins: PinKnowledge
): IncomingMessage => ({
  ...messageFields(id, message),
  fileIds,
  ...pinnedOf(message, pins),
});

export const reactionsReplaced = (
  conversationId: ExternalId,
  messageId: ExternalId,
  message: SlackMessage
): ChatChange => ({
  _tag: "ReactionsReplaced",
  conversationId,
  messageId,
  reactions: message.reactions.map((reaction) => ({
    emoji: reaction.name,
    memberIds: toIds(reaction.users),
    ...(reaction.url === undefined ? {} : { url: reaction.url }),
  })),
});

export const messageChanges = (
  conversationId: ExternalId,
  message: SlackMessage,
  pins: PinKnowledge = "partial"
): readonly ChatChange[] => {
  const id = toId(message.ts);
  if (id === null || !isTs(id)) {
    return [];
  }
  const sentAt = tsToDate(id);
  const files = uniqueFiles([
    ...message.files,
    ...sharedFiles(message.attachments),
  ]);
  return [
    ...files.map(([fileId, file]) => fileUpserted(fileId, file, sentAt)),
    {
      _tag: "MessageUpserted",
      conversationId,
      message: incomingMessage(
        id,
        message,
        files.map(([fileId]) => fileId),
        pins
      ),
    },
    reactionsReplaced(conversationId, id, message),
  ];
};

const APPLY_ORDER: Readonly<Partial<Record<ChatChange["_tag"], number>>> = {
  FileUpserted: 0,
  MessageUpserted: 1,
};
const LAST = 2;

const applyRank = (change: ChatChange) => APPLY_ORDER[change._tag] ?? LAST;

export const historyChanges = (
  conversationId: ExternalId,
  messages: readonly SlackMessage[]
): readonly ChatChange[] =>
  messages
    .flatMap((message) => messageChanges(conversationId, message, "complete"))
    .map((change, index) => ({ change, index }))
    .sort(
      (a, b) => applyRank(a.change) - applyRank(b.change) || a.index - b.index
    )
    .map(({ change }) => change);
