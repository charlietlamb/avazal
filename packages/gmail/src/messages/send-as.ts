import { EmailAddress } from "@avazal/schema/mail/sending/recipient";
import type { SendAsAlias } from "@avazal/schema/mail/sending/send-as";
import { Array as Arr, Option, Schema } from "effect";
import type { SendAsEntry } from "../transport/wire";
import { htmlText } from "./mail-text";

const toEmail = Schema.decodeUnknownOption(EmailAddress);

const verified = (entry: SendAsEntry) =>
  entry.isPrimary || entry.verificationStatus === "accepted";

const signatureText = (html: string | undefined) => {
  const text = htmlText(html ?? "");
  return text === "" ? null : text;
};

const toAlias = (entry: SendAsEntry): Option.Option<SendAsAlias> =>
  Option.map(toEmail(entry.sendAsEmail), (email) => ({
    email,
    displayName: entry.displayName,
    isDefault: entry.isDefault,
    isPrimary: entry.isPrimary,
    signature: signatureText(entry.signature),
  }));

export const verifiedAliases = (entries: readonly SendAsEntry[]) =>
  Arr.filterMap(entries.filter(verified), toAlias);
