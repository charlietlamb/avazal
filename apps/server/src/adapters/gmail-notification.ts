import { GmailNotification } from "@avazal/mail/services/sync/notify-mailbox";
import { Schema } from "effect";

const decodeJson = Schema.decodeUnknownOption(
  Schema.parseJson(GmailNotification)
);

export const decodeGmailNotification = (base64: string) =>
  decodeJson(Buffer.from(base64, "base64").toString());
