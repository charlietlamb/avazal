import { parseAddress } from "@avazal/schema/mail/sending/recipient";
import { displayName } from "../address";
import { stripQuotedAndSignature } from "@avazal/schema/mail/content/quoted";
import { truncate } from "../facts/excerpt";
import { stripMarkup } from "./neutralize";

const THREAD_MESSAGES = 10;
const LATEST_CHARS = 3000;
const EARLIER_CHARS = 800;

export interface PromptMessage {
  readonly at: Date;
  readonly from: string;
  readonly fromOwner: boolean;
  readonly text: string;
}

export interface StoredPromptMessage {
  readonly at: Date;
  readonly fromAddress: string;
  readonly fromOwner: boolean;
  readonly text: string;
}

export const toPromptMessage = (
  message: StoredPromptMessage
): PromptMessage => ({
  at: message.at,
  from: displayName(parseAddress(message.fromAddress)),
  fromOwner: message.fromOwner,
  text: message.text,
});

export const asData = (text: string) =>
  stripMarkup(text).replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export const asAttribute = (text: string) => asData(text).replaceAll('"', "'");

const promptDate = (at: Date) =>
  at.toISOString().slice(0, 16).replace("T", " ");

export const latestBodies = (
  thread: readonly PromptMessage[],
  count: number
) => {
  const recent = thread.slice(-count);
  return recent.map((message, index) => ({
    message,
    body: truncate(
      stripQuotedAndSignature(message.text),
      index === recent.length - 1 ? LATEST_CHARS : EARLIER_CHARS
    ),
  }));
};

export const renderThread = (thread: readonly PromptMessage[]) =>
  latestBodies(thread, THREAD_MESSAGES)
    .map(({ message, body }) =>
      [
        `<email from="${asAttribute(message.from)}" author="${message.fromOwner ? "owner" : "other"}" date="${promptDate(message.at)} UTC">`,
        asData(body),
        "</email>",
      ].join("\n")
    )
    .join("\n\n");
