import type { ObjectRef } from "../object-ref";
import { httpsUrl } from "./url";

const SEARCH = /^#search\/rfc822msgid(?::|%3A)(.+)$/i;
const THREAD = /\/([A-Za-z0-9]{16,})$/;

export const bracketed = (messageId: string) => {
  const bare = messageId.trim().replace(/^<|>$/g, "");
  return bare === "" ? null : `<${bare}>`;
};

export const gmailMessageUrl = (rfc822Id: string) =>
  `https://mail.google.com/mail/u/0/#search/rfc822msgid%3A${encodeURIComponent(rfc822Id.replace(/^<|>$/g, ""))}`;

export const parseGmail = (raw: string): ObjectRef | null => {
  const url = httpsUrl(raw);
  if (url?.hostname !== "mail.google.com") {
    return null;
  }
  const search = SEARCH.exec(url.hash);
  if (search?.[1] !== undefined) {
    const rfc822Id = bracketed(decodeURIComponent(search[1]));
    return rfc822Id === null ? null : { _tag: "MailMessage", rfc822Id };
  }
  const threadId = THREAD.exec(url.hash)?.[1];
  return threadId === undefined ? null : { _tag: "MailThread", threadId };
};
