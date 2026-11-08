import { describe, expect, test } from "bun:test";
import { EmailAddress } from "@avazal/schema/mail/sending/recipient";
import { encodeMime } from "../../src/domain/mime/mime";
import { MessageId, type ResolvedEmail } from "../../src/domain/mime/outgoing";

const recipient = (email: string, name?: string) => ({
  email: EmailAddress.make(email),
  ...(name === undefined ? {} : { name }),
});

const email = (overrides: Partial<ResolvedEmail>): ResolvedEmail => ({
  from: recipient("olive@acme.test", "Olive Owner"),
  to: [recipient("maya@fund.example", "Maya Chen")],
  cc: [],
  bcc: [],
  subject: "Term sheet",
  body: { text: "Yes, Friday works.\n\n-- \nOlive" },
  messageId: MessageId.make("<mmid_abc@acme.test>"),
  attachments: [],
  ...overrides,
});

const DATE = new Date("2026-10-19T09:58:00.000Z");

const lines = (...parts: readonly string[]) => parts.join("\r\n");

const ENVELOPE_TAIL = [
  "Date: Mon, 19 Oct 2026 09:58:00 +0000",
  "Message-ID: <mmid_abc@acme.test>",
  "MIME-Version: 1.0",
];

const PLAIN_BODY = [
  "Content-Type: text/plain; charset=UTF-8",
  "Content-Transfer-Encoding: 7bit",
  "",
  "Yes, Friday works.",
  "",
  "-- ",
  "Olive",
];

describe("encodeMime", () => {
  test("a plain ASCII message", () => {
    expect(encodeMime(email({}), DATE)).toBe(
      lines(
        "From: Olive Owner <olive@acme.test>",
        "To: Maya Chen <maya@fund.example>",
        "Subject: Term sheet",
        ...ENVELOPE_TAIL,
        ...PLAIN_BODY
      )
    );
  });

  test("encoded words for a non-ASCII name and subject", () => {
    expect(
      encodeMime(
        email({
          from: recipient("jose@acme.test", "José Müller"),
          subject: "Café ☕ plans für Größe",
        }),
        DATE
      )
    ).toBe(
      lines(
        "From: =?UTF-8?B?Sm9zw6kgTcO8bGxlcg==?= <jose@acme.test>",
        "To: Maya Chen <maya@fund.example>",
        "Subject: =?UTF-8?B?Q2Fmw6kg4piVIHBsYW5zIGbDvHIgR3LDtsOfZQ==?=",
        ...ENVELOPE_TAIL,
        ...PLAIN_BODY
      )
    );
  });

  test("folds a long subject and a long address list at 78 characters", () => {
    expect(
      encodeMime(
        email({
          subject:
            "A long subject line that keeps going past the seventy eight character limit for sure",
          to: [
            recipient("a@x.example", "Ann Lee"),
            recipient("b@x.example", "Bo Diaz"),
            recipient("c@x.example", "Cy Twombly"),
            recipient("d@x.example"),
          ],
        }),
        DATE
      )
    ).toBe(
      lines(
        "From: Olive Owner <olive@acme.test>",
        "To: Ann Lee <a@x.example>, Bo Diaz <b@x.example>, Cy Twombly <c@x.example>,",
        " d@x.example",
        "Subject: A long subject line that keeps going past the seventy eight character",
        " limit for sure",
        ...ENVELOPE_TAIL,
        ...PLAIN_BODY
      )
    );
  });

  test("splits a long non-ASCII subject into encoded words under 75 characters", () => {
    const raw = encodeMime(
      email({ subject: "Überprüfung der Größenänderung ".repeat(4) }),
      DATE
    );
    const subject = raw.split("\r\nDate:")[0]?.split("Subject:")[1] ?? "";

    expect(subject).toBe(
      [
        "",
        " =?UTF-8?B?w5xiZXJwcsO8ZnVuZyBkZXIgR3LDtsOfZW7DpG5kZXJ1bmcgw5xiZXJwcsO8?=",
        " =?UTF-8?B?ZnVuZyBkZXIgR3LDtsOfZW7DpG5kZXJ1bmcgw5xiZXJwcsO8ZnVuZyBkZXIg?=",
        " =?UTF-8?B?R3LDtsOfZW7DpG5kZXJ1bmcgw5xiZXJwcsO8ZnVuZyBkZXIgR3LDtsOfZW4=?=",
        " =?UTF-8?B?w6RuZGVydW5nIA==?=",
      ].join("\r\n")
    );
    expect(raw.split("\r\n").every((line) => line.length <= 78)).toBe(true);
  });

  test("quoted-printable for a long or non-ASCII body line", () => {
    expect(
      encodeMime(
        email({
          body: { text: `${"x".repeat(80)}\nshort = line \nnaïve` },
        }),
        DATE
      )
    ).toBe(
      lines(
        "From: Olive Owner <olive@acme.test>",
        "To: Maya Chen <maya@fund.example>",
        "Subject: Term sheet",
        ...ENVELOPE_TAIL,
        "Content-Type: text/plain; charset=UTF-8",
        "Content-Transfer-Encoding: quoted-printable",
        "",
        `${"x".repeat(75)}=`,
        "xxxxx",
        "short =3D line=20",
        "na=C3=AFve"
      )
    );
  });

  test("multipart/alternative with a boundary from the Message-ID when html is set", () => {
    expect(
      encodeMime(email({ body: { text: "Hi", html: "<p>Hi</p>" } }), DATE)
    ).toBe(
      lines(
        "From: Olive Owner <olive@acme.test>",
        "To: Maya Chen <maya@fund.example>",
        "Subject: Term sheet",
        ...ENVELOPE_TAIL,
        'Content-Type: multipart/alternative; boundary="=_avz_mmid_abc_acme_test"',
        "",
        "--=_avz_mmid_abc_acme_test",
        "Content-Type: text/plain; charset=UTF-8",
        "Content-Transfer-Encoding: 7bit",
        "",
        "Hi",
        "--=_avz_mmid_abc_acme_test",
        "Content-Type: text/html; charset=UTF-8",
        "Content-Transfer-Encoding: 7bit",
        "",
        "<p>Hi</p>",
        "--=_avz_mmid_abc_acme_test--"
      )
    );
  });

  test("writes Cc and threading headers, and Bcc only when asked", () => {
    const threaded = email({
      cc: [recipient("jo@fund.example", "Lee, Jo")],
      bcc: [recipient("audit@acme.test")],
      subject: "Re: Term sheet",
      threading: {
        providerThreadId: "thread-7",
        inReplyTo: "<m2@fund.example>",
        references: ["<m1@acme.test>", "<m2@fund.example>"],
      },
    });
    const headers = (raw: string) =>
      raw
        .split("\r\n")
        .filter((line) =>
          ["Cc:", "Bcc:", "In-Reply-To:", "References:"].some((name) =>
            line.startsWith(name)
          )
        );

    expect(headers(encodeMime(threaded, DATE))).toEqual([
      'Cc: "Lee, Jo" <jo@fund.example>',
      "In-Reply-To: <m2@fund.example>",
      "References: <m1@acme.test> <m2@fund.example>",
    ]);
    expect(headers(encodeMime(threaded, DATE, { bccHeader: true })).at(1)).toBe(
      "Bcc: audit@acme.test"
    );
  });

  test("a line break in a name or subject cannot add a header", () => {
    const raw = encodeMime(
      email({
        to: [recipient("maya@fund.example", "Maya\r\nBcc: thief@example.com")],
        subject: "Hi\r\nX-Injected: yes",
      }),
      DATE
    );

    expect(raw.split("\r\n").slice(1, 3)).toEqual([
      'To: "Maya Bcc: thief@example.com" <maya@fund.example>',
      "Subject: Hi X-Injected: yes",
    ]);
  });
});
