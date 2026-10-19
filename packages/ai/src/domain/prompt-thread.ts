import { stripQuotedAndSignature, truncate } from "./excerpt";

const THREAD_MESSAGES = 10;
const LATEST_CHARS = 3000;
const EARLIER_CHARS = 800;

export interface PromptMessage {
  readonly at: Date;
  readonly from: string;
  readonly fromOwner: boolean;
  readonly text: string;
}

const HTML_COMMENT = /<!--[\s\S]*?-->/g;
const HTML_TAG = /<\/?[a-z][^>]*>/gi;
const ZERO_WIDTH = /[​-‍⁠﻿]/g;

export const asData = (text: string) =>
  text
    .replace(HTML_COMMENT, " ")
    .replace(HTML_TAG, " ")
    .replace(ZERO_WIDTH, "")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

export const asAttribute = (text: string) => asData(text).replaceAll('"', "'");

const promptDate = (at: Date) =>
  at.toISOString().slice(0, 16).replace("T", " ");

const renderMessage = (message: PromptMessage, maxChars: number) => {
  const author = message.fromOwner ? "owner" : "other";
  const body = truncate(stripQuotedAndSignature(message.text), maxChars);
  return [
    `<email from="${asAttribute(message.from)}" author="${author}" date="${promptDate(message.at)} UTC">`,
    asData(body),
    "</email>",
  ].join("\n");
};

export const renderThread = (thread: readonly PromptMessage[]) => {
  const recent = thread.slice(-THREAD_MESSAGES);
  return recent
    .map((message, index) =>
      renderMessage(
        message,
        index === recent.length - 1 ? LATEST_CHARS : EARLIER_CHARS
      )
    )
    .join("\n\n");
};
