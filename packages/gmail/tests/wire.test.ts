import { expect, test } from "bun:test";
import { Schema } from "effect";
import { decodeBatch, encodeBatch } from "../src/batch";
import { toBody } from "../src/body";
import { toProviderMessage } from "../src/messages";
import { Message } from "../src/wire";

const encode = (text: string) => Buffer.from(text).toString("base64url");

test("encodes a batch request and decodes a batch response", () => {
  const request = encodeBatch("b", ["/gmail/v1/users/me/messages/a"]);
  const parts = decodeBatch(
    "multipart/mixed; boundary=batch_x",
    [
      "--batch_x",
      "Content-Type: application/http",
      "Content-ID: <response-0>",
      "",
      "HTTP/1.1 200 OK",
      "Content-Type: application/json",
      "",
      '{"id":"a"}',
      "--batch_x",
      "Content-Type: application/http",
      "Content-ID: <response-1>",
      "",
      "HTTP/1.1 404 Not Found",
      "",
      "{}",
      "--batch_x--",
    ].join("\r\n")
  );

  expect(request).toBe(
    "--b\r\nContent-Type: application/http\r\nContent-ID: <0>\r\n\r\nGET /gmail/v1/users/me/messages/a\r\n\r\n--b--"
  );
  expect(parts).toEqual([
    { contentId: "0", status: 200, body: '{"id":"a"}' },
    { contentId: "1", status: 404, body: "{}" },
  ]);
});

test("maps labels to folders and walks nested parts for bodies", () => {
  const message = Schema.decodeUnknownSync(Message)({
    id: "m1",
    threadId: "t1",
    labelIds: ["SENT", "UNREAD"],
    snippet: "Hello",
    internalDate: "5000",
    payload: {
      mimeType: "multipart/mixed",
      headers: [
        { name: "from", value: "Me <me@example.com>" },
        { name: "To", value: "you@example.com" },
        { name: "Subject", value: "Report" },
      ],
      parts: [
        {
          mimeType: "multipart/alternative",
          parts: [
            { mimeType: "text/plain", body: { data: encode("plain text") } },
            { mimeType: "text/html", body: { data: encode("<b>html</b>") } },
          ],
        },
        { mimeType: "application/pdf", body: {} },
      ],
    },
  });

  expect(toProviderMessage(message)).toEqual({
    providerMessageId: "m1",
    providerThreadId: "t1",
    from: "Me <me@example.com>",
    to: "you@example.com",
    cc: "",
    headers: {},
    labelIds: ["SENT", "UNREAD"],
    subject: "Report",
    snippet: "Hello",
    internalDate: new Date(5000),
    folder: "sent",
    unread: true,
    starred: false,
  });
  expect(toBody(message)).toEqual({ text: "plain text", html: "<b>html</b>" });
});

test("decodes a body in its declared charset", () => {
  const message = Schema.decodeUnknownSync(Message)({
    id: "m2",
    threadId: "t2",
    internalDate: "0",
    payload: {
      mimeType: "text/plain",
      headers: [
        { name: "Content-Type", value: 'text/plain; charset="ISO-8859-1"' },
      ],
      body: {
        data: Buffer.from([0x63, 0x61, 0x66, 0xe9]).toString("base64url"),
      },
    },
  });

  expect(toBody(message)).toEqual({ text: "café", html: undefined });
});
