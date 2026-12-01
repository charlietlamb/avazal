import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";

const ACKS = new Set([
  "ok",
  "okay",
  "k",
  "kk",
  "thanks",
  "thank you",
  "thanks a lot",
  "thx",
  "ty",
  "+1",
  "got it",
  "sounds good",
  "nice",
  "cool",
  "lol",
  "np",
  "no worries",
  "will do",
  "noted",
]);

const SHORTCODE = /:[a-z0-9_+-]+:/g;
const PICTOGRAPH =
  /\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f/gu;
const FILLER = /[\s.!,]+/g;

const acknowledgement = (text: string) =>
  text.toLowerCase().replace(FILLER, " ").trim();

export const isTrivial = ({
  attachments,
  content,
  files,
}: Pick<ChatMessage, "attachments" | "content" | "files">) => {
  if (files.length > 0 || attachments.length > 0) {
    return false;
  }
  const said = acknowledgement(
    plainText(content).replace(SHORTCODE, " ").replace(PICTOGRAPH, " ")
  );
  return said === "" || ACKS.has(said);
};
