import { describe, expect, test } from "bun:test";
import { EmailAddress } from "@avazal/schema/recipient";
import { MessageId } from "../src/domain/outgoing";
import {
  type RecipientMessage,
  replyMessage,
  replyRecipients,
} from "../src/domain/reply";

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

describe("replyRecipients", () => {
  test("replies to all: sender plus other To in To, other Cc in Cc, never the owner, no duplicates", () => {
    expect(
      replyRecipients(
        [OWNER],
        [
          message({
            toAddress:
              "Olive <OLIVE@acme.test>, Sam <sam@acme.test>, maya@fund.example",
            ccAddress: `"Lee, Jo" <jo@fund.example>, sam@acme.test, ${OWNER}`,
          }),
        ]
      )
    ).toEqual({
      to: [
        recipient("maya@fund.example", "Maya Chen"),
        recipient("sam@acme.test", "Sam"),
      ],
      cc: [recipient("jo@fund.example", "Lee, Jo")],
    });
  });

  test("uses Reply-To for the sender slot", () => {
    expect(
      replyRecipients(
        [OWNER],
        [message({ headers: { "reply-to": "Desk <desk@fund.example>" } })]
      )
    ).toEqual({ to: [recipient("desk@fund.example", "Desk")], cc: [] });
  });

  test("answers the latest inbound message even when the owner wrote after it", () => {
    expect(
      replyRecipients(
        [OWNER],
        [
          message({ fromAddress: "bo@x.example" }),
          message({
            fromOwner: true,
            fromAddress: OWNER,
            toAddress: "bo@x.example",
          }),
        ]
      )
    ).toEqual({ to: [recipient("bo@x.example")], cc: [] });
  });

  test("an owner-only thread goes back to the owner's own recipients", () => {
    expect(
      replyRecipients(
        [OWNER],
        [
          message({
            fromOwner: true,
            fromAddress: OWNER,
            toAddress: "bo@x.example",
            ccAddress: "lin@x.example",
          }),
        ]
      )
    ).toEqual({
      to: [recipient("bo@x.example")],
      cc: [recipient("lin@x.example")],
    });
  });

  test("reply-all excludes every alias of the owner, not just the primary", () => {
    expect(
      replyRecipients(
        [OWNER, "sales@acme.test", "olive@acme.example"],
        [
          message({
            toAddress: "Sales <SALES@acme.test>, sam@acme.test",
            ccAddress: `olive@acme.example, ${OWNER}, jo@fund.example`,
          }),
        ]
      )
    ).toEqual({
      to: [
        recipient("maya@fund.example", "Maya Chen"),
        recipient("sam@acme.test"),
      ],
      cc: [recipient("jo@fund.example")],
    });
  });

  test("drops addresses that are not sendable", () => {
    expect(
      replyRecipients(
        [OWNER],
        [message({ toAddress: `${OWNER}, undisclosed-recipients:;` })]
      )
    ).toEqual({ to: [recipient("maya@fund.example", "Maya Chen")], cc: [] });
  });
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
