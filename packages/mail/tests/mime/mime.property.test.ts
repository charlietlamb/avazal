import { describe, expect, test } from "bun:test";
import { parseOutgoing } from "@avazal/fakes/gmail/mail/outgoing";
import { AttachmentKey } from "@avazal/schema/mail/content/attachment";
import {
  EmailAddress,
  type Recipient,
} from "@avazal/schema/mail/sending/recipient";
import { assertProperty } from "@avazal/testing/property/runs";
import { FastCheck } from "effect";
import { encodeMime } from "../../src/domain/mime/mime";
import { MessageId, type ResolvedEmail } from "../../src/domain/mime/outgoing";

const ENCODED_WORD = /=\?UTF-8\?B\?([^?]*)\?=/g;
const BETWEEN_WORDS = /\?=\s+=\?/g;
const FOLD = /\r\n(?=[ \t])/g;

const decodeWords = (value: string) =>
  value
    .replace(BETWEEN_WORDS, "?==?")
    .replace(ENCODED_WORD, (_, encoded: string) =>
      Buffer.from(encoded, "base64").toString("utf8")
    );

const headerFields = (raw: string) => {
  const head = raw.split("\r\n\r\n")[0] ?? "";
  return new Map(
    head
      .replace(FOLD, "")
      .split("\r\n")
      .map((line) => {
        const colon = line.indexOf(":");
        return [line.slice(0, colon), line.slice(colon + 2)] as const;
      })
  );
};

const splitMailboxes = (value: string) => {
  const parts: string[] = [];
  let current = "";
  let quoted = false;
  let escaped = false;
  for (const character of value) {
    if (escaped) {
      escaped = false;
    } else if (quoted && character === "\\") {
      escaped = true;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      parts.push(current);
      current = "";
      continue;
    }
    current += character;
  }
  return [...parts, current].map((part) => part.trim());
};

const decodePhrase = (phrase: string) =>
  phrase.startsWith('"')
    ? phrase.slice(1, -1).replace(/\\(.)/g, "$1")
    : decodeWords(phrase);

const decodeMailbox = (mailbox: string) => {
  const open = mailbox.lastIndexOf("<");
  if (open === -1) {
    return { email: mailbox };
  }
  return {
    email: mailbox.slice(open + 1, -1),
    name: decodePhrase(mailbox.slice(0, open).trim()),
  };
};

const decodeAddresses = (value: string | undefined) =>
  value === undefined ? [] : splitMailboxes(value).map(decodeMailbox);

const ALPHABET = [..."abcXYZ019 ,.;:\"'\\()<>@[]=?-_éßüÅ☕中😀"];

const text = (maxLength: number) =>
  FastCheck.array(FastCheck.constantFrom(...ALPHABET), {
    minLength: 1,
    maxLength,
  })
    .map((characters) => characters.join("").trim())
    .filter((value) => value !== "");

const address = FastCheck.tuple(
  FastCheck.stringMatching(/^[a-z][a-z0-9.]{0,15}$/),
  FastCheck.stringMatching(/^[a-z]{1,12}$/)
).map(([local, domain]) => EmailAddress.make(`${local}@${domain}.example`));

const recipient: FastCheck.Arbitrary<Recipient> = FastCheck.record(
  { email: address, name: text(40) },
  { requiredKeys: ["email"] }
);

const outgoing = FastCheck.record({
  from: recipient,
  to: FastCheck.array(recipient, { minLength: 1, maxLength: 6 }),
  cc: FastCheck.array(recipient, { maxLength: 4 }),
  subject: text(120),
});

type Generated =
  typeof outgoing extends FastCheck.Arbitrary<infer A> ? A : never;

const asEmail = (input: Generated): ResolvedEmail => {
  const [first, ...rest] = input.to;
  return {
    ...input,
    to: [first ?? input.from, ...rest],
    bcc: [],
    body: { text: "Body" },
    messageId: MessageId.make("<mmid_prop@acme.test>"),
    attachments: [],
  };
};

describe("encodeMime properties", () => {
  test("headers decode back to the input names, addresses, and subject", () => {
    assertProperty(
      FastCheck.property(outgoing, (input) => {
        const email = asEmail(input);
        const raw = encodeMime(email, new Date(0));
        const fields = headerFields(raw);

        expect({
          from: decodeAddresses(fields.get("From")),
          to: decodeAddresses(fields.get("To")),
          cc: decodeAddresses(fields.get("Cc")),
          subject: decodeWords(fields.get("Subject") ?? ""),
        }).toEqual({
          from: [email.from],
          to: [...email.to],
          cc: [...email.cc],
          subject: email.subject,
        });
        expect(
          [...raw.matchAll(ENCODED_WORD)].every(([word]) => word.length <= 75)
        ).toBe(true);
      }),
      { runs: 300 }
    );
  });

  test("attachments decode back to their filenames, types, and bytes", () => {
    const file = FastCheck.record({
      filename: text(120),
      contentType: FastCheck.constantFrom(
        "application/pdf",
        "image/png",
        "text/plain",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      ),
      bytes: FastCheck.uint8Array({ maxLength: 3000 }),
    });
    assertProperty(
      FastCheck.property(
        outgoing,
        FastCheck.array(file, { minLength: 1, maxLength: 4 }),
        FastCheck.boolean(),
        (input, files, html) => {
          const base = asEmail(input);
          const raw = encodeMime(
            {
              ...base,
              body: html ? { text: "Body", html: "<p>Body</p>" } : base.body,
              attachments: files.map((generated) => ({
                ...generated,
                key: AttachmentKey.make("org/org_1/att_1"),
                size: generated.bytes.byteLength,
              })),
            },
            new Date(0)
          );
          const parsed = parseOutgoing(raw);

          expect(
            parsed.files.map((decoded) => ({
              filename: decoded.filename,
              contentType: decoded.contentType,
              bytes: [...Buffer.from(decoded.data, "base64url")],
            }))
          ).toEqual(
            files.map((generated) => ({
              filename: generated.filename,
              contentType: generated.contentType,
              bytes: [...generated.bytes],
            }))
          );
          expect(parsed.text).toBe("Body");
          expect(raw.split("\r\n").every((line) => line.length <= 998)).toBe(
            true
          );
        }
      ),
      { runs: 200 }
    );
  });
});
