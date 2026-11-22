import type { MessageFields } from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import { truncate } from "../facts/excerpt";
import { neutralizeInstructions } from "../prompts/neutralize";

const MESSAGE_CHARS = 2000;
const EARLIER_CHARS = 600;

export const chatText = (message: MessageFields) =>
  plainText(message.content).trim();

const said = (message: MessageFields, maxChars: number) => ({
  author: message.author._tag === "App" ? "app" : "person",
  text: truncate(neutralizeInstructions(chatText(message)), maxChars),
});

export const chatState = (context: {
  readonly earlier: readonly MessageFields[];
  readonly message: MessageFields;
}) => ({
  message: said(context.message, MESSAGE_CHARS),
  earlier: context.earlier.map((message) => said(message, EARLIER_CHARS)),
});
