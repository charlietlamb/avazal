import {
  automatedRule,
  inSpamOrTrash,
  isFromOwner,
} from "@avazal/schema/mail/automated";
import { stripQuotedAndSignature } from "@avazal/schema/mail/content/quoted";
import { Option } from "effect";
import type { FeedMessage, GmailDelivery } from "./gmail-message";

export const INBOX = "INBOX";

const labelled = (message: FeedMessage) => ({
  providerLabels: message.labels,
});

const targeted = (message: FeedMessage, targets: readonly string[]) =>
  isFromOwner(labelled(message)) ||
  targets.some((label) => message.labels.includes(label));

const automated = (message: FeedMessage) =>
  automatedRule({
    from: message.from,
    gmailLabels: message.labels,
    headers: message.headers,
  }) !== undefined;

export const deliveryOf = (
  owner: string,
  targets: readonly string[],
  message: FeedMessage
): Option.Option<GmailDelivery> => {
  if (
    inSpamOrTrash(labelled(message)) ||
    automated(message) ||
    !targeted(message, targets)
  ) {
    return Option.none();
  }
  const { body: _body, headers: _headers, ...core } = message;
  return Option.some({
    ...core,
    owner,
    text: stripQuotedAndSignature(message.body),
  });
};
