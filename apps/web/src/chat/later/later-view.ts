import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { formatSize } from "@avazal/schema/mail/content/attachment";
import { fileTitle } from "@/chat/media/file-kinds";
import { fileBadge } from "@/lib/storage/file-name";

const fileSummary = (file: ChatFile) =>
  [
    fileTitle(file),
    fileBadge(file.name, file.fileType?.toUpperCase()),
    file.size === null ? "" : formatSize(file.size),
  ]
    .filter((part) => part !== "")
    .join(" · ");

export const laterPreview = (message: ChatMessage | null) => {
  if (message === null || message.deletedAt !== null) {
    return "This message is no longer available.";
  }
  const text = shortcodeText(plainText(message.content)).trim();
  const [file] = message.files;
  if (text !== "" || file === undefined) {
    return text;
  }
  return fileSummary(file);
};
