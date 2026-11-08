import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";

type BlankMessage = Pick<
  ChatMessage,
  "author" | "content" | "conversationId" | "id" | "sentAt"
> &
  Partial<Pick<ChatMessage, "files">>;

export const blankMessage = ({
  files = [],
  ...message
}: BlankMessage): ChatMessage => ({
  ...message,
  kind: "message",
  system: null,
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files,
  reactions: [],
  pinned: false,
  deletedAt: null,
});

export const hostedFile = (
  file: Pick<ChatFile, "id" | "mimeType" | "name" | "size">
): ChatFile => ({
  ...file,
  title: null,
  fileType: null,
  mode: "hosted",
  imageSize: null,
  access: "ok",
  deletedAt: null,
});
