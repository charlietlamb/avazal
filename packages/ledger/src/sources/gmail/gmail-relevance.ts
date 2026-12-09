import {
  automatedRule,
  inSpamOrTrash,
  isFromOwner,
} from "@avazal/mail-rules/automated";
import { stripQuotedAndSignature } from "@avazal/mail-rules/quoted";
import { Option } from "effect";
import type { FeedMessage, GmailDelivery } from "./gmail-message";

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
  const {
    body: _body,
    gmailAddition: _receipt,
    headers: _headers,
    ...core
  } = message;
  return Option.some({
    ...core,
    owner,
    text: stripQuotedAndSignature(message.body),
  });
};
