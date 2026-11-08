import type { Recipient } from "@avazal/schema/mail/sending/recipient";

const MAX_LINE = 78;
const MAX_WORD_BYTES = 45;
const LINE_BREAKS = /[\r\n]+/g;
const NEEDS_ENCODING = /[^\x20-\x7e]|=\?/;
const SPECIALS = /[()<>[\]:;@\\,."]/;
const QUOTED_CHARACTERS = /["\\]/g;

export const singleLine = (value: string) => value.replace(LINE_BREAKS, " ");

const utf8Chunks = (value: string) => {
  const chunks: string[] = [];
  let current = "";
  for (const character of value) {
    const next = current + character;
    if (Buffer.byteLength(next) > MAX_WORD_BYTES) {
      chunks.push(current);
      current = character;
    } else {
      current = next;
    }
  }
  return current === "" ? chunks : [...chunks, current];
};

const encodedWords = (value: string) =>
  utf8Chunks(value)
    .map((chunk) => `=?UTF-8?B?${Buffer.from(chunk).toString("base64")}?=`)
    .join(" ");

export const unstructured = (value: string) => {
  const line = singleLine(value);
  return NEEDS_ENCODING.test(line) ? encodedWords(line) : line;
};

const phrase = (name: string) => {
  const line = singleLine(name);
  if (NEEDS_ENCODING.test(line)) {
    return encodedWords(line);
  }
  return SPECIALS.test(line)
    ? `"${line.replace(QUOTED_CHARACTERS, "\\$&")}"`
    : line;
};

const mailbox = (recipient: Recipient) =>
  recipient.name === undefined || recipient.name.trim() === ""
    ? recipient.email
    : `${phrase(recipient.name)} <${recipient.email}>`;

export const addressList = (recipients: readonly Recipient[]) =>
  recipients.map(mailbox).join(", ");

export const foldHeader = (name: string, value: string) => {
  const lines: string[] = [];
  let line = `${name}:`;
  for (const word of value.split(" ")) {
    if (line.length + 1 + word.length > MAX_LINE && line.trim() !== "") {
      lines.push(line);
      line = "";
    }
    line = `${line} ${word}`;
  }
  return [...lines, line].join("\r\n");
};
