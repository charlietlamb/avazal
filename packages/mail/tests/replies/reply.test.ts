import { describe, expect, test } from "bun:test";
import { EmailAddress } from "@avazal/schema/mail/sending/recipient";
import { MessageId } from "../../src/domain/mime/outgoing";
import { replyMessage } from "../../src/domain/replies/reply";
import type { RecipientMessage } from "../../src/domain/replies/reply-recipients";

const OWNER = "olive@acme.test";
const FROM = { email: EmailAddress.make(OWNER), name: "Olive Owner" };
const MESSAGE_ID = MessageId.make("<mmid_1@acme.test>");

const recipient = (email: string, name?: string) => ({
  email: EmailAddress.make(email),
  ...(name === undefined ? {} : { name }),
});

const message = (overrides: Partial<RecipientMessage>): RecipientMessage => ({
  fromAddress: "Maya Chen <maya@fund.example>",
  toAddress: `Olive <${OWNER}>`,
  ccAddress: "",
  fromOwner: false,
  headers: {},
  ...overrides,
});

describe("replyMessage", () => {
  test("threads the reply and appends the signature after the delimiter", () => {
    const messages = [
      message({
        headers: {
          "message-id": "<m2@fund.example>",
          references: "<m1@acme.test>",
        },
      }),
    ];
    expect(
      replyMessage({
        body: "Yes, Friday works.\n",
        from: FROM,
        messageId: MESSAGE_ID,
        messages,
        providerThreadId: "thr-1",
        recipients: {
          to: [recipient("maya@fund.example", "Maya Chen")],
          cc: [recipient("sam@acme.test")],
        },
        signature: "Olive Owner\nAcme",
        subject: "Term sheet",
      })
    ).toEqual({
      from: FROM,
      to: [recipient("maya@fund.example", "Maya Chen")],
      cc: [recipient("sam@acme.test")],
      bcc: [],
      subject: "Re: Term sheet",
      body: { text: "Yes, Friday works.\n\n-- \nOlive Owner\nAcme" },
      threading: {
        providerThreadId: "thr-1",
        inReplyTo: "<m2@fund.example>",
        references: ["<m1@acme.test>", "<m2@fund.example>"],
      },
      messageId: MESSAGE_ID,
      attachments: [],
    });
  });

  test("keeps an existing Re: prefix and omits empty threading headers", () => {
    expect(
      replyMessage({
        body: "Ok",
        from: FROM,
        messageId: MESSAGE_ID,
        messages: [message({})],
        providerThreadId: "thr-2",
        recipients: { to: [recipient("maya@fund.example")], cc: [] },
        signature: null,
        subject: "RE: Lunch",
      })
    ).toEqual({
      from: FROM,
      to: [recipient("maya@fund.example")],
      cc: [],
      bcc: [],
      subject: "RE: Lunch",
      body: { text: "Ok" },
      threading: { providerThreadId: "thr-2" },
      messageId: MESSAGE_ID,
      attachments: [],
    });
  });
});
