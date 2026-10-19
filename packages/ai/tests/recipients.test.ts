import { describe, expect, test } from "bun:test";
import {
  type RecipientMessage,
  replyRecipients,
} from "../src/domain/recipients";
import { replyMessage } from "../src/domain/reply-message";

const OWNER = "olive@acme.test";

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
      replyRecipients(OWNER, [
        message({
          toAddress:
            "Olive <OLIVE@acme.test>, Sam <sam@acme.test>, maya@fund.example",
          ccAddress: `"Lee, Jo" <jo@fund.example>, sam@acme.test, ${OWNER}`,
        }),
      ])
    ).toEqual({
      to: ["Maya Chen <maya@fund.example>", "Sam <sam@acme.test>"],
      cc: ['"Lee, Jo" <jo@fund.example>'],
    });
  });

  test("uses Reply-To for the sender slot", () => {
    expect(
      replyRecipients(OWNER, [
        message({ headers: { "reply-to": "Desk <desk@fund.example>" } }),
      ])
    ).toEqual({ to: ["Desk <desk@fund.example>"], cc: [] });
  });

  test("answers the latest inbound message even when the owner wrote after it", () => {
    expect(
      replyRecipients(OWNER, [
        message({ fromAddress: "bo@x.example" }),
        message({
          fromOwner: true,
          fromAddress: OWNER,
          toAddress: "bo@x.example",
        }),
      ])
    ).toEqual({ to: ["bo@x.example"], cc: [] });
  });

  test("an owner-only thread goes back to the owner's own recipients", () => {
    expect(
      replyRecipients(OWNER, [
        message({
          fromOwner: true,
          fromAddress: OWNER,
          toAddress: "bo@x.example",
          ccAddress: "lin@x.example",
        }),
      ])
    ).toEqual({ to: ["bo@x.example"], cc: ["lin@x.example"] });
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
        messages,
        providerThreadId: "thr-1",
        recipients: {
          to: ["Maya Chen <maya@fund.example>"],
          cc: ["sam@acme.test"],
        },
        signature: "Olive Owner\nAcme",
        subject: "Term sheet",
      })
    ).toEqual({
      to: "Maya Chen <maya@fund.example>",
      cc: "sam@acme.test",
      subject: "Re: Term sheet",
      text: "Yes, Friday works.\n\n-- \nOlive Owner\nAcme",
      providerThreadId: "thr-1",
      inReplyTo: "<m2@fund.example>",
      references: "<m1@acme.test> <m2@fund.example>",
    });
  });

  test("keeps an existing Re: prefix and omits empty Cc and threading headers", () => {
    expect(
      replyMessage({
        body: "Ok",
        messages: [message({})],
        providerThreadId: "thr-2",
        recipients: { to: ["maya@fund.example"], cc: [] },
        signature: null,
        subject: "RE: Lunch",
      })
    ).toEqual({
      to: "maya@fund.example",
      subject: "RE: Lunch",
      text: "Ok",
      providerThreadId: "thr-2",
    });
  });
});
