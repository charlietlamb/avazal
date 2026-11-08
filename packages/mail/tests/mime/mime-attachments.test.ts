import { describe, expect, test } from "bun:test";
import { AttachmentKey } from "@avazal/schema/mail/content/attachment";
import { EmailAddress } from "@avazal/schema/mail/sending/recipient";
import { encodeMime, topContentType } from "../../src/domain/mime/mime";
import {
  type AttachmentFile,
  MessageId,
  type ResolvedEmail,
} from "../../src/domain/mime/outgoing";

const file = (
  filename: string,
  bytes: Uint8Array,
  contentType = "application/pdf"
): AttachmentFile => ({
  key: AttachmentKey.make("org/org_1/att_1"),
  filename,
  contentType,
  size: bytes.byteLength,
  bytes,
});

const email = (overrides: Partial<ResolvedEmail>): ResolvedEmail => ({
  from: { email: EmailAddress.make("olive@acme.test") },
  to: [{ email: EmailAddress.make("maya@fund.example") }],
  cc: [],
  bcc: [],
  subject: "Deck",
  body: { text: "Attached." },
  messageId: MessageId.make("<mmid_abc@acme.test>"),
  attachments: [],
  ...overrides,
});

const DATE = new Date("2026-10-19T09:58:00.000Z");
const TOP_CONTENT_TYPE = /^Content-Type: (.+)$/m;

const content = (raw: string) => raw.split("MIME-Version: 1.0\r\n")[1];

describe("encodeMime attachments", () => {
  test("multipart/mixed with the body first, then base64 parts", () => {
    const raw = encodeMime(
      email({
        attachments: [
          file("deck.pdf", Buffer.from("hello")),
          file("notes.txt", Buffer.from("a\nb"), "text/plain"),
        ],
      }),
      DATE
    );

    expect(content(raw)).toBe(
      [
        'Content-Type: multipart/mixed; boundary="=_avz_mixed_mmid_abc_acme_test"',
        "",
        "--=_avz_mixed_mmid_abc_acme_test",
        "Content-Type: text/plain; charset=UTF-8",
        "Content-Transfer-Encoding: 7bit",
        "",
        "Attached.",
        "--=_avz_mixed_mmid_abc_acme_test",
        "Content-Type: application/pdf;",
        ' name="deck.pdf"',
        "Content-Transfer-Encoding: base64",
        "Content-Disposition: attachment;",
        ' filename="deck.pdf"',
        "",
        "aGVsbG8=",
        "--=_avz_mixed_mmid_abc_acme_test",
        "Content-Type: text/plain;",
        ' name="notes.txt"',
        "Content-Transfer-Encoding: base64",
        "Content-Disposition: attachment;",
        ' filename="notes.txt"',
        "",
        "YQpi",
        "--=_avz_mixed_mmid_abc_acme_test--",
      ].join("\r\n")
    );
  });

  test("nests multipart/alternative inside multipart/mixed when html is set", () => {
    const raw = encodeMime(
      email({
        body: { text: "Hi", html: "<p>Hi</p>" },
        attachments: [file("a.pdf", Buffer.from("x"))],
      }),
      DATE
    );

    expect(content(raw)?.split("\r\n").slice(0, 16)).toEqual([
      'Content-Type: multipart/mixed; boundary="=_avz_mixed_mmid_abc_acme_test"',
      "",
      "--=_avz_mixed_mmid_abc_acme_test",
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
      "--=_avz_mmid_abc_acme_test--",
    ]);
  });

  test("RFC 2231 filename* for a non-ASCII name with a plain fallback", () => {
    const raw = encodeMime(
      email({ attachments: [file("Résumé ☕.pdf", Buffer.from("x"))] }),
      DATE
    );

    expect(raw.split("\r\n").filter((line) => line.includes("name"))).toEqual([
      ' name="R_sum_ _.pdf"',
      ' filename="R_sum_ _.pdf";',
      " filename*=UTF-8''R%C3%A9sum%C3%A9%20%E2%98%95.pdf",
    ]);
  });

  test("continues a long encoded filename across parameter sections", () => {
    const raw = encodeMime(
      email({ attachments: [file(`${"ü".repeat(30)}.pdf`, Buffer.from("x"))] }),
      DATE
    );
    const sections = raw
      .split("\r\n")
      .filter((line) => line.startsWith(" filename*"));

    expect(sections).toEqual([
      ` filename*0*=UTF-8''${"%C3%BC".repeat(10)};`,
      ` filename*1*=${"%C3%BC".repeat(10)};`,
      ` filename*2*=${"%C3%BC".repeat(10)};`,
      " filename*3*=.pdf",
    ]);
  });

  test("base64 lines are 76 characters", () => {
    const bytes = new Uint8Array(1000).map((_, index) => index % 256);
    const raw = encodeMime(
      email({ attachments: [file("data.bin", bytes)] }),
      DATE
    );
    const encoded = raw
      .split('filename="data.bin"\r\n\r\n')[1]
      ?.split("\r\n--")[0];
    const lines = encoded?.split("\r\n") ?? [];

    expect(lines.slice(0, -1).every((line) => line.length === 76)).toBe(true);
    expect(Buffer.from(lines.join(""), "base64")).toEqual(Buffer.from(bytes));
  });

  test("topContentType matches the top Content-Type header", () => {
    for (const sample of [
      email({}),
      email({ body: { text: "Attached.", html: "<p>Attached.</p>" } }),
      email({ attachments: [file("a.pdf", Buffer.from("x"))] }),
    ]) {
      expect(topContentType(sample)).toBe(
        encodeMime(sample, DATE).match(TOP_CONTENT_TYPE)?.[1] ?? ""
      );
    }
  });
});
