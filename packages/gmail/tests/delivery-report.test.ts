import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { toBody } from "../src/messages/body";
import { Message } from "../src/transport/wire";
import {
  gmailMailerDaemon,
  ORIGINAL_MESSAGE_ID,
  outlookNdr,
} from "./fixtures/delivery-reports";

const decode = Schema.decodeUnknownSync(Message);

describe("delivery reports", () => {
  test("a Gmail mailer-daemon bounce yields its recipient, status and original Message-ID", () => {
    const body = toBody(decode(gmailMailerDaemon));
    expect(body.deliveryReport).toEqual([
      {
        finalRecipient: "gone@northwind.example",
        action: "failed",
        status: "5.1.1",
        diagnosticCode:
          "550-5.1.1 The email account that you tried to reach does not exist. Please try double-checking the recipient's email address for typos or unnecessary spaces. For more information, go to https://support.google.com/mail/?p=NoSuchUser 41be03b00d2f7-b6a1c2 - gsmtp",
        remoteMta:
          "aspmx.l.google.com. (2607:f8b0:4864:20::1b, the server for the domain northwind.example.)",
        originalMessageId: ORIGINAL_MESSAGE_ID,
      },
    ]);
    expect(body.text).toContain("** Address not found **");
  });

  test("an Outlook NDR unfolds its diagnostic and reads the rfc822 headers part", () => {
    const body = toBody(decode(outlookNdr));
    expect(body.deliveryReport).toEqual([
      {
        finalRecipient: "maya@contoso.example",
        action: "failed",
        status: "5.7.515",
        diagnosticCode:
          "550 5.7.515 Access denied, sending domain fund.example doesn't meet the required authentication level. The sender's domain in the 5322.From address doesn't meet the authentication requirements defined for the sender.",
        originalMessageId: ORIGINAL_MESSAGE_ID,
      },
    ]);
  });

  test("ordinary mail has no delivery report", () => {
    const body = toBody(
      decode({
        id: "1",
        threadId: "1",
        internalDate: "0",
        payload: {
          mimeType: "text/plain",
          body: { data: Buffer.from("hello").toString("base64url") },
        },
      })
    );
    expect(body).toEqual({ html: undefined, text: "hello" });
  });
});
