import { formatSize } from "@avazal/schema/attachment";
import type { ChatFile, ChatMessage } from "@avazal/schema/chat-message";
import { plainText } from "@avazal/schema/chat-rich-text";
import { shortcodeText } from "@avazal/schema/emoji-text";
import { fileTitle } from "@/chat/file-kinds";
import { fileBadge } from "@/lib/file-name";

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
