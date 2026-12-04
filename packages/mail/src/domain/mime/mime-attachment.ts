import { BASE64_LINE } from "@avazal/schema/mail/content/attachment";
import type { AttachmentFile } from "./outgoing";

const MAX_SEGMENT = 60;
const PLAIN_FILENAME = /^[\x20-\x7e]*$/;
const UNSAFE_FALLBACK = /[^\x20-\x7e]|["\\]/g;
const LINE_BREAKS = /[\r\n]+/g;
const ATTRIBUTE_CHAR = /[A-Za-z0-9!#$&+\-.^_`|~]/;

const QUOTED_CHARACTERS = /["\\]/g;

const quoted = (value: string) =>
  `"${value.replace(QUOTED_CHARACTERS, "\\$&")}"`;

const percentEncoded = (value: string) =>
  [...value].map((character) =>
    ATTRIBUTE_CHAR.test(character)
      ? character
      : [...Buffer.from(character)]
          .map((byte) => `%${byte.toString(16).toUpperCase().padStart(2, "0")}`)
          .join("")
  );

const segments = (tokens: readonly string[]) => {
  const result: string[] = [];
  let current = "";
  for (const token of tokens) {
    if (current.length + token.length > MAX_SEGMENT) {
      result.push(current);
      current = "";
    }
    current += token;
  }
  return [...result, current];
};

const extendedParameter = (name: string, value: string) => {
  const parts = segments(percentEncoded(value));
  if (parts.length === 1) {
    return [`${name}*=UTF-8''${parts[0]}`];
  }
  return parts.map((part, index) =>
    index === 0 ? `${name}*0*=UTF-8''${part}` : `${name}*${index}*=${part}`
  );
};

const filenameParameters = (filename: string) => {
  const name = filename.replace(LINE_BREAKS, " ");
  if (PLAIN_FILENAME.test(name) && name.length <= MAX_SEGMENT) {
    return [`filename=${quoted(name)}`];
  }
  return [
    `filename=${quoted(name.replace(UNSAFE_FALLBACK, "_"))}`,
    ...extendedParameter("filename", name),
  ];
};

const base64Lines = (bytes: Uint8Array) => {
  const encoded = Buffer.from(bytes).toString("base64");
  const lines: string[] = [];
  for (let start = 0; start < encoded.length; start += BASE64_LINE) {
    lines.push(encoded.slice(start, start + BASE64_LINE));
  }
  return lines;
};

const withParameters = (header: string, parameters: readonly string[]) =>
  [header, ...parameters].join(";\r\n ");

export const attachmentPart = (file: AttachmentFile) => {
  const parameters = filenameParameters(file.filename);
  const fallback = (parameters[0] ?? "").slice("filename=".length);
  return [
    withParameters(`Content-Type: ${file.contentType}`, [`name=${fallback}`]),
    "Content-Transfer-Encoding: base64",
    withParameters("Content-Disposition: attachment", parameters),
    "",
    ...base64Lines(file.bytes),
  ];
};
