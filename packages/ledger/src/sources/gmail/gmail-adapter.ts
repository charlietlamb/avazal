import { Effect, Either, Schema } from "effect";
import {
  MappedEvents,
  MappingFailed,
  type SourceAdapterShape,
} from "../source-adapter";
import { decodeGmailDelivery, type GmailDelivery } from "./gmail-message";

const decodeOutputs = Schema.decodeUnknown(MappedEvents);

const MAX_TITLE = 300;
const MAX_TEXT = 65_536;

export const emailActor = (email: string) =>
  `email:user:${email.toLowerCase()}`;

const gmailSubject = (id: string) => `gmail:${id}`;

const emails = (addresses: GmailDelivery["to"]) =>
  addresses.map(({ email }) => email.toLowerCase());

const isSent = (message: GmailDelivery) => message.labels.includes("SENT");

const onlyCopied = (message: GmailDelivery) => {
  const owner = message.owner.toLowerCase();
  return (
    emails(message.cc).includes(owner) && !emails(message.to).includes(owner)
  );
};

const addresseeOf = (message: GmailDelivery) =>
  isSent(message) || onlyCopied(message)
    ? {}
    : { addressee: emailActor(message.owner) };

const eventOf = (message: GmailDelivery) => ({
  slot: "message",
  eventKey: message.id,
  refTier: "verified" as const,
  event: {
    type: isSent(message) ? "gmail.message.sent" : "gmail.message.received",
    subject: gmailSubject(message.id),
    title: (message.subject.trim() || "(no subject)").slice(0, MAX_TITLE),
    occurredAt: message.sentAt,
    ...(message.from.email === ""
      ? {}
      : { actor: emailActor(message.from.email) }),
    ...(message.text === "" ? {} : { text: message.text.slice(0, MAX_TEXT) }),
    ...(message.url === undefined ? {} : { url: message.url }),
    refs:
      message.rootId === message.id
        ? []
        : [{ to: gmailSubject(message.rootId), rel: "replies_to" }],
    data: {
      threadId: message.threadId,
      mailbox: message.owner.toLowerCase(),
      from: message.from.email.toLowerCase(),
      to: emails(message.to),
      cc: emails(message.cc),
      labels: message.labels,
      important: message.labels.includes("IMPORTANT"),
      ...addresseeOf(message),
      ...(message.from.name ? { actorName: message.from.name } : {}),
    },
  },
});

const unsigned = () => Either.left("unsigned" as const);

export const gmailAdapter: SourceAdapterShape = {
  basis: "gmail",
  keptHeaders: [],
  mappable: false,
  scheme: unsigned,
  map: (delivery) =>
    decodeGmailDelivery(delivery.body).pipe(
      Effect.map((message) => [eventOf(message)]),
      Effect.flatMap(decodeOutputs),
      Effect.mapError(
        () => new MappingFailed({ reason: "Not a valid Gmail message" })
      )
    ),
};
