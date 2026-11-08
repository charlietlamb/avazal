import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { missingInlineImages, toBody } from "../src/messages/body";
import { Message } from "../src/transport/wire";

const data = (bytes: Buffer) => bytes.toString("base64url");
const utf8 = (text: string) => data(Buffer.from(text));

const leaf = (mimeType: string, text: string, contentType = mimeType) => ({
  mimeType,
  headers: [{ name: "Content-Type", value: contentType }],
  body: { data: utf8(text) },
});
const multipart = (subtype: string, ...parts: readonly unknown[]) => ({
  mimeType: `multipart/${subtype}`,
  parts,
});
const attachment = (filename: string, mimeType: string, text = "x") => ({
  mimeType,
  filename,
  headers: [
    {
      name: "Content-Disposition",
      value: `attachment; filename="${filename}"`,
    },
  ],
  body: { data: utf8(text) },
});
const image = (contentId: string, body: Record<string, string>) => ({
  mimeType: "image/png",
  filename: `${contentId}.png`,
  headers: [
    { name: "Content-ID", value: `<${contentId}>` },
    { name: "Content-Disposition", value: "inline" },
  ],
  body,
});

const message = (payload: unknown) =>
  Schema.decodeUnknownSync(Message)({
    id: "m",
    threadId: "t",
    internalDate: "0",
    payload,
  });

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

describe("toBody picks the right parts", () => {
  test.each([
    [
      "plain only",
      leaf("text/plain", "Hello\r\nthere"),
      { text: "Hello\nthere", html: undefined },
    ],
    [
      "html only derives text",
      leaf("text/html", "<p>Hi</p><p>Bye</p>"),
      { text: "Hi\n\nBye", html: "<p>Hi</p><p>Bye</p>" },
    ],
    [
      "alternative keeps both, preferring the last of each",
      multipart(
        "alternative",
        leaf("text/plain", "plain"),
        leaf("text/html", "<b>rich</b>")
      ),
      { text: "plain", html: "<b>rich</b>" },
    ],
    [
      "related uses its root part",
      multipart(
        "related",
        multipart(
          "alternative",
          leaf("text/plain", "plain"),
          leaf("text/html", "<p>root</p>")
        ),
        image("logo", { data: data(PNG) })
      ),
      { text: "plain", html: "<p>root</p>" },
    ],
    [
      "mixed skips attachments, including text ones",
      multipart(
        "mixed",
        leaf("text/html", "<div>Body</div>"),
        attachment("report.pdf", "application/pdf"),
        attachment("notes.txt", "text/plain", "not the body")
      ),
      { text: "Body", html: "<div>Body</div>" },
    ],
    [
      "mixed joins inline text sections",
      multipart(
        "mixed",
        leaf("text/plain", "First"),
        leaf("text/plain", "Second")
      ),
      { text: "First\n\nSecond", html: undefined },
    ],
    [
      "mixed html and text sections stay in order",
      multipart(
        "mixed",
        leaf("text/html", "<p>Rich</p>"),
        leaf("text/plain", "a < b")
      ),
      {
        text: "Rich\n\na < b",
        html: '<p>Rich</p><div style="white-space:pre-wrap">a &lt; b</div>',
      },
    ],
    [
      "format=flowed is unwrapped",
      leaf(
        "text/plain",
        "one \r\ntwo\r\n\r\nthree",
        "text/plain; charset=utf-8; format=flowed"
      ),
      { text: "one two\n\nthree", html: undefined },
    ],
    [
      "an embedded message renders its body",
      multipart("mixed", leaf("text/plain", "See below"), {
        mimeType: "message/rfc822",
        parts: [leaf("text/plain", "Inner")],
      }),
      { text: "See below\n\nInner", html: undefined },
    ],
    [
      "an empty payload is empty",
      multipart("mixed"),
      { text: "", html: undefined },
    ],
  ])("%s", (_, payload, expected) => {
    expect(toBody(message(payload))).toEqual(expected);
  });

  test.each([
    [
      "iso-8859-1",
      Buffer.from("Réunion à Genève", "latin1"),
      "Réunion à Genève",
    ],
    [
      "windows-1251",
      Buffer.from([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]),
      "Привет",
    ],
    ["unknown-charset", Buffer.from("fallback"), "fallback"],
  ])("decodes %s", (charset, bytes, expected) => {
    const body = toBody(
      message({
        mimeType: "text/plain",
        headers: [
          { name: "Content-Type", value: `text/plain; charset="${charset}"` },
        ],
        body: { data: data(bytes) },
      })
    );
    expect(body.text).toBe(expected);
  });
});

describe("inline cid images", () => {
  const related = (imageBody: Record<string, string>) =>
    message(
      multipart(
        "related",
        leaf(
          "text/html",
          '<img src="cid:logo@example"><img src="CID:missing@example">'
        ),
        image("logo@example", imageBody),
        image("unused@example", { attachmentId: "att-unused" })
      )
    );

  test("inline data becomes a data URI", () => {
    expect(toBody(related({ data: data(PNG) })).html).toBe(
      '<img src="data:image/png;base64,iVBORw=="><img src="CID:missing@example">'
    );
  });

  test("only referenced images without data need fetching", () => {
    expect(missingInlineImages(related({ attachmentId: "att-logo" }))).toEqual([
      "att-logo",
    ]);
    expect(missingInlineImages(related({ data: data(PNG) }))).toEqual([]);
  });

  test("fetched attachments resolve, unfetched ones stay as cid", () => {
    const body = toBody(
      related({ attachmentId: "att-logo" }),
      new Map([["att-logo", data(PNG)]])
    );
    expect(body.html).toBe(
      '<img src="data:image/png;base64,iVBORw=="><img src="CID:missing@example">'
    );
    expect(toBody(related({ attachmentId: "att-logo" })).html).toBe(
      '<img src="cid:logo@example"><img src="CID:missing@example">'
    );
  });
});
